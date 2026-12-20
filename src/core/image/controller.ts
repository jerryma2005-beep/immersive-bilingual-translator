import type { PublicSettings } from '@/src/types';
import { AppError, getErrorMessage } from '@/src/utils/errors';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import { matchesShortcut } from '@/src/utils/shortcut';
import { resolveImageSource } from './content-source';
import { collectPageImages, findImageBySrc, isEditableTarget } from './dom-targets';
import { isHoverImageEligible, MangaScanner } from './manga-scanner';
import { ImageOverlayLayer } from './overlay-layer';

interface ImageJob {
  requestId: string;
  manga: boolean;
  phase: 'queued' | 'loading' | 'settled';
}

interface QueueItem {
  image: HTMLImageElement;
  manga: boolean;
}

const MAX_CONCURRENT_IMAGES = 2;
const MAX_PAGE_IMAGES = 24;

/**
 * 内容脚本图片/漫画控制器：
 * 悬停「译」按钮、右键/批量入口、漫画模式懒加载与下一张预取、任务排队/取消、
 * 设置同步（漫画开关、强制横排、原图/译图快捷键）与 Background `image/translate` 通信。
 */
export class ImageTranslationController {
  private settings: PublicSettings | null = null;
  private readonly layer: ImageOverlayLayer;
  private readonly scanner: MangaScanner;
  private readonly jobs = new Map<HTMLImageElement, ImageJob>();
  private readonly queue: QueueItem[] = [];
  private activeCount = 0;
  private sequence = 0;
  private mangaActive = false;
  private started = false;

  constructor() {
    this.layer = new ImageOverlayLayer({
      onHoverTranslate: (image) => {
        this.enqueueTranslation(image, false);
      },
      onCloseImage: (image) => {
        this.closeImage(image);
      },
    });
    this.scanner = new MangaScanner((image, next) => {
      if (!this.settings?.image.mangaMode) return;
      this.enqueueTranslation(image, true);
      if (next) this.enqueueTranslation(next, true);
    });
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    document.addEventListener('pointermove', this.onPointerMove, true);
    document.addEventListener('keydown', this.onKeyDown, true);
    document.addEventListener('scroll', this.onScroll, true);
    window.addEventListener('resize', this.onScroll);
  }

  dispose(): void {
    document.removeEventListener('pointermove', this.onPointerMove, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    document.removeEventListener('scroll', this.onScroll, true);
    window.removeEventListener('resize', this.onScroll);
    this.mangaActive = false;
    this.scanner.dispose();
    this.cancelAll();
    this.layer.dispose();
    this.settings = null;
    this.started = false;
  }

  setSettings(next: PublicSettings | null): void {
    const previous = this.settings;
    this.settings = next;
    if (!next) {
      this.disableManga();
      return;
    }
    const nextManga = next.image.mangaMode;
    if (previous && previous.image.mangaMode !== nextManga) {
      if (nextManga) this.enableManga();
      else this.disableManga();
    } else if (!previous && nextManga) {
      this.enableManga();
    }
    if (!nextManga && this.mangaActive) this.disableManga();
  }

  /** 右键菜单 / Popup 流程：按 src 找到当前页面 <img> 并翻译；找不到返回 false。 */
  translateBySrc(srcUrl: string): boolean {
    const image = findImageBySrc(srcUrl, location.href);
    if (!image) return false;
    this.enqueueTranslation(image, false);
    return true;
  }

  /** 「翻译本页图片」按钮：翻译当前文档中 >150×150 的图片（最多 24 张，排队并发 2）。 */
  translatePageImages(): number {
    if (!this.settings) return 0;
    let count = 0;
    for (const image of collectPageImages(MAX_PAGE_IMAGES)) {
      if (this.layer.hasActiveOverlay(image)) continue;
      if (this.enqueueTranslation(image, false)) count += 1;
    }
    return count;
  }

  private enableManga(): void {
    if (this.mangaActive) return;
    this.mangaActive = true;
    this.scanner.start();
  }

  private disableManga(): void {
    if (!this.mangaActive) return;
    this.mangaActive = false;
    this.scanner.stop();
    this.clearAll();
  }

  private enqueueTranslation(image: HTMLImageElement, manga: boolean): boolean {
    if (!this.settings || !image.isConnected) return false;
    if (this.layer.hasActiveOverlay(image)) return false;
    const existing = this.jobs.get(image);
    if (existing && existing.phase !== 'settled') return false;
    this.sequence += 1;
    const job: ImageJob = {
      requestId: `img-${Date.now().toString(36)}-${this.sequence}`,
      manga,
      phase: 'queued',
    };
    this.jobs.set(image, job);
    this.layer.showLoading(image);
    this.queue.push({ image, manga });
    void this.pump();
    return true;
  }

  private pump(): void {
    while (this.activeCount < MAX_CONCURRENT_IMAGES && this.queue.length > 0) {
      const item = this.queue.shift();
      if (!item) break;
      const job = this.jobs.get(item.image);
      if (!job || job.phase !== 'queued') continue;
      job.phase = 'loading';
      this.activeCount += 1;
      void this.runJob(item.image, job).finally(() => {
        this.activeCount -= 1;
        this.pump();
      });
    }
  }

  private async runJob(image: HTMLImageElement, job: ImageJob): Promise<void> {
    try {
      const source = await resolveImageSource(image);
      if (this.jobs.get(image) !== job || !image.isConnected) return;
      const result = await sendRuntimeMessage('image/translate', {
        requestId: job.requestId,
        mangaMode: job.manga,
        ...source,
      });
      if (this.jobs.get(image) !== job || !image.isConnected) return;
      if (result.blocks.length === 0) {
        this.layer.showError(image, '未识别到可翻译文字');
        job.phase = 'settled';
        return;
      }
      await this.layer.showResult(
        image,
        result.imageDataUrl,
        result.width,
        result.height,
        result.blocks,
        { forceHorizontal: this.settings?.image.forceHorizontal ?? false },
      );
      if (this.jobs.get(image) !== job) return;
      job.phase = 'settled';
    } catch (error) {
      if (this.jobs.get(image) !== job) return;
      if (error instanceof AppError && error.code === 'CANCELLED') return;
      this.layer.showError(image, getErrorMessage(error));
      job.phase = 'settled';
    }
  }

  private closeImage(image: HTMLImageElement): void {
    const job = this.jobs.get(image);
    this.jobs.delete(image);
    if (job && job.phase !== 'settled') this.cancelRequest(job.requestId);
    this.layer.remove(image);
  }

  private cancelRequest(requestId: string): void {
    void sendRuntimeMessage('image/cancel', { requestId }).catch(() => undefined);
  }

  private cancelAll(): void {
    for (const job of this.jobs.values()) {
      if (job.phase !== 'settled') this.cancelRequest(job.requestId);
    }
    this.jobs.clear();
    this.queue.length = 0;
  }

  private clearAll(): void {
    this.cancelAll();
    this.layer.clear();
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (!this.settings) return;
    // 指针位于插件阴影 UI（悬停「译」/原图/关闭按钮）内时，保持按钮状态不因重定向到 host 而隐藏。
    if (event.composedPath().includes(this.layer.host)) return;
    const target = event.target;
    if (!(target instanceof HTMLImageElement) || !isHoverImageEligible(target)) {
      this.layer.hideHoverButton();
      return;
    }
    if (this.layer.hasActiveOverlay(target)) {
      this.layer.hideHoverButton();
      return;
    }
    if (this.layer.getHoverImage() !== target) this.layer.showHoverButton(target);
  };

  private readonly onScroll = (): void => {
    this.layer.hideHoverButton();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.isComposing || event.defaultPrevented) return;
    if (isEditableTarget(event.target)) return;
    const settings = this.settings;
    if (!settings || !this.layer.hasAnyFrame()) return;
    if (!matchesShortcut(event, settings.shortcuts.toggleImageTranslation)) return;
    event.preventDefault();
    event.stopPropagation();
    this.layer.toggleShowOriginal();
  };
}
