const UI_CONTAINER_SELECTOR =
  'my-immersive-root, my-immersive-image-ui, my-immersive-yt-control, my-immersive-yt-subtitles';

const CHROME_CONTAINER_SELECTOR =
  'header, nav, footer, aside, [role="banner"], [role="navigation"], [role="contentinfo"]';

/** 悬停「译」按钮的资格：渲染尺寸严格大于 150×150，且不在插件自己的 Shadow UI 内。 */
export function isHoverImageEligible(image: HTMLImageElement): boolean {
  if (!(image instanceof HTMLImageElement) || !image.isConnected) return false;
  if (image.closest(UI_CONTAINER_SELECTOR)) return false;
  const rect = image.getBoundingClientRect();
  return rect.width > 150 && rect.height > 150;
}

/** 漫画模式自动扫描：页面主内容中的大尺寸图片（按文档顺序），跳过导航/页眉页脚/插件 UI。 */
export function findMangaCandidates(root: ParentNode = document): HTMLImageElement[] {
  const candidates: HTMLImageElement[] = [];
  for (const image of root.querySelectorAll<HTMLImageElement>('img')) {
    if (!image.isConnected) continue;
    if (image.closest(UI_CONTAINER_SELECTOR) || image.closest(CHROME_CONTAINER_SELECTOR)) continue;
    if (image.naturalWidth < 200 || image.naturalHeight < 200) continue;
    const rect = image.getBoundingClientRect();
    if (Math.max(rect.width, rect.height) < 480 || Math.min(rect.width, rect.height) < 240) continue;
    candidates.push(image);
  }
  return candidates;
}

/**
 * 漫画页懒加载扫描器：
 * - IntersectionObserver 以视口上下各 50% 为预加载带，仅在候选图片接近/进入视口时通知；
 * - 收到某张图片的相交事件时，同时通知下一张候选图实现「预翻译下一张」；
 * - MutationObserver + 图片 load 事件防抖重扫（350ms），候选集不变时不重建观察器。
 */
export class MangaScanner {
  private observer: IntersectionObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private rescanTimer: number | null = null;
  private candidates: HTMLImageElement[] = [];
  private active = false;

  constructor(
    private readonly onCandidate: (image: HTMLImageElement, next: HTMLImageElement | null) => void,
  ) {}

  start(): void {
    if (this.active) return;
    this.active = true;
    document.addEventListener('load', this.onLoad, true);
    window.addEventListener('resize', this.onResize);
    this.mutationObserver = new MutationObserver(() => this.scheduleRescan());
    this.mutationObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'srcset', 'style', 'class', 'width', 'height'],
    });
    this.rescan();
  }

  stop(): void {
    if (!this.active) return;
    this.active = false;
    document.removeEventListener('load', this.onLoad, true);
    window.removeEventListener('resize', this.onResize);
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    if (this.rescanTimer !== null) window.clearTimeout(this.rescanTimer);
    this.rescanTimer = null;
    this.observer?.disconnect();
    this.observer = null;
    this.candidates = [];
  }

  dispose(): void {
    this.stop();
  }

  private readonly onLoad = (event: Event): void => {
    if (event.target instanceof HTMLImageElement) this.scheduleRescan();
  };

  private readonly onResize = (): void => {
    this.scheduleRescan();
  };

  private scheduleRescan(): void {
    if (!this.active || this.rescanTimer !== null) return;
    this.rescanTimer = window.setTimeout(() => {
      this.rescanTimer = null;
      this.rescan();
    }, 350);
  }

  private rescan(): void {
    if (!this.active) return;
    const next = findMangaCandidates();
    const same =
      next.length === this.candidates.length &&
      next.every((image, index) => image === this.candidates[index]);
    if (same) return;
    this.observer?.disconnect();
    this.candidates = next;
    this.observer = null;
    if (next.length === 0) return;
    this.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const image = entry.target;
          if (!(image instanceof HTMLImageElement) || !image.isConnected) continue;
          const index = this.candidates.indexOf(image);
          if (index < 0) continue;
          this.onCandidate(image, this.candidates[index + 1] ?? null);
        }
      },
      { root: null, rootMargin: '50% 0px 50% 0px', threshold: 0.01 },
    );
    for (const image of next) this.observer.observe(image);
  }
}
