import type { ImageTextBlock } from '@/src/types/image';
import { IMAGE_LAYER_CSS } from './overlay-styles';
import { HoverTranslateButton } from './overlay-hover';
import { createFrameEntry, type FrameEntry } from './overlay-frame';
import { drawTranslatedImage, type DrawImageOptions } from './renderer';

const ISOLATED_EVENTS = [
  'click',
  'dblclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'pointermove',
  'wheel',
  'touchstart',
  'touchend',
  'keydown',
  'keyup',
  'keypress',
];

export interface ImageLayerCallbacks {
  onHoverTranslate: (image: HTMLImageElement) => void;
  onCloseImage: (image: HTMLImageElement) => void;
}

/**
 * 全局唯一的图片翻译 UI 层（Shadow DOM，fixed 覆盖视口）：
 * 为每个翻译过的 <img> 维护一个精准对齐的 Canvas 覆盖层、原图透视按钮、状态 pill 与悬停「译」按钮。
 * 只负责 DOM/Canvas 呈现，不参与网络/设置逻辑。
 */
export class ImageOverlayLayer {
  readonly host: HTMLElement;
  private readonly shadow: ShadowRoot;
  private readonly layer: HTMLDivElement;
  private readonly hover: HoverTranslateButton;
  private readonly frames = new Map<HTMLImageElement, FrameEntry>();
  private frameHandle = 0;
  private callbacks: ImageLayerCallbacks;

  constructor(callbacks: ImageLayerCallbacks) {
    this.callbacks = callbacks;
    this.host = document.createElement('my-immersive-image-ui');
    this.host.setAttribute('data-mit-img-layer', '');
    this.shadow = this.host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = IMAGE_LAYER_CSS;
    this.layer = document.createElement('div');
    this.layer.className = 'layer';
    this.shadow.append(styleEl, this.layer);
    this.hover = new HoverTranslateButton(this.shadow, (image) =>
      this.callbacks.onHoverTranslate(image),
    );
    for (const type of ISOLATED_EVENTS) {
      this.shadow.addEventListener(type, (event) => event.stopPropagation());
    }
    (document.documentElement ?? document.body).appendChild(this.host);
    this.ensureLoop();
  }

  setCallbacks(callbacks: ImageLayerCallbacks): void {
    this.callbacks = callbacks;
  }

  hasActiveOverlay(image: HTMLImageElement): boolean {
    const entry = this.frames.get(image);
    return Boolean(entry && entry.state !== 'error');
  }

  hasAnyFrame(): boolean {
    return this.frames.size > 0;
  }

  showLoading(image: HTMLImageElement): void {
    const entry = this.ensureFrame(image);
    entry.token += 1;
    entry.state = 'loading';
    entry.frame.className = 'frame is-loading';
    entry.pill.hidden = false;
    entry.pill.textContent = '翻译中…';
    entry.frame.classList.remove('peek');
    this.positionEntry(entry);
  }

  showError(image: HTMLImageElement, message: string): void {
    const entry = this.ensureFrame(image);
    entry.token += 1;
    entry.state = 'error';
    entry.frame.className = 'frame is-error';
    entry.pill.hidden = false;
    entry.pill.textContent = message;
    entry.frame.classList.remove('peek');
    this.positionEntry(entry);
  }

  /** 从 Background 返回的无污染 data URL 绘制覆盖层；过期请求的结果会被忽略。 */
  async showResult(
    image: HTMLImageElement,
    imageDataUrl: string,
    width: number,
    height: number,
    blocks: readonly ImageTextBlock[],
    options: DrawImageOptions,
  ): Promise<void> {
    const entry = this.ensureFrame(image);
    entry.token += 1;
    const token = entry.token;
    entry.state = 'loading';
    entry.frame.className = 'frame is-loading';
    entry.pill.hidden = false;
    entry.pill.textContent = '正在重绘译文…';
    const source = new Image();
    source.decoding = 'async';
    source.src = imageDataUrl;
    await source.decode();
    if (this.frames.get(image) !== entry || entry.token !== token) return;
    drawTranslatedImage(entry.canvas, source, width, height, blocks, options);
    if (this.frames.get(image) !== entry || entry.token !== token) return;
    entry.state = 'ready';
    entry.frame.className = 'frame is-ready';
    entry.pill.textContent = '';
    entry.pill.hidden = true;
    entry.frame.classList.remove('peek');
    this.positionEntry(entry);
  }

  remove(image: HTMLImageElement): void {
    const entry = this.frames.get(image);
    if (!entry) return;
    entry.token += 1;
    entry.frame.remove();
    this.frames.delete(image);
    if (this.hover.hoverImage === image) this.hideHoverButton();
    if (this.frames.size === 0 && !this.hover.hoverImage) this.stopLoop();
  }

  clear(): void {
    for (const entry of this.frames.values()) {
      entry.token += 1;
      entry.frame.remove();
    }
    this.frames.clear();
    this.hideHoverButton();
    this.setShowOriginal(false);
    this.stopLoop();
  }

  dispose(): void {
    this.clear();
    this.host.remove();
  }

  setShowOriginal(show: boolean): void {
    this.host.classList.toggle('show-original', show);
  }

  toggleShowOriginal(): boolean {
    const next = !this.host.classList.contains('show-original');
    this.setShowOriginal(next);
    return next;
  }

  isShowingOriginal(): boolean {
    return this.host.classList.contains('show-original');
  }

  showHoverButton(image: HTMLImageElement): void {
    this.hover.show(image);
    this.ensureLoop();
  }

  hideHoverButton(): void {
    this.hover.hide();
    if (this.frames.size === 0) this.stopLoop();
  }

  getHoverImage(): HTMLImageElement | null {
    return this.hover.hoverImage;
  }

  private ensureFrame(image: HTMLImageElement): FrameEntry {
    const existing = this.frames.get(image);
    if (existing) return existing;
    const entry = createFrameEntry(image, (target) => this.callbacks.onCloseImage(target));
    if (image.id) entry.frame.setAttribute('data-mit-img-image', image.id);
    this.frames.set(image, entry);
    this.layer.appendChild(entry.frame);
    this.ensureLoop();
    return entry;
  }

  private positionEntry(entry: FrameEntry): void {
    const rect = entry.image.getBoundingClientRect();
    const visible =
      entry.image.isConnected &&
      rect.width >= 2 &&
      rect.height >= 2 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (!visible) {
      entry.frame.style.display = 'none';
      return;
    }
    entry.frame.style.display = 'block';
    entry.frame.style.left = `${rect.left}px`;
    entry.frame.style.top = `${rect.top}px`;
    entry.frame.style.width = `${rect.width}px`;
    entry.frame.style.height = `${rect.height}px`;
  }

  private ensureLoop(): void {
    if (!this.frameHandle) this.frameHandle = window.requestAnimationFrame(this.tick);
  }

  private stopLoop(): void {
    if (this.frameHandle) window.cancelAnimationFrame(this.frameHandle);
    this.frameHandle = 0;
  }

  private readonly tick = (): void => {
    this.frameHandle = 0;
    if (!this.host.isConnected) return;
    for (const [image, entry] of [...this.frames]) {
      if (!image.isConnected) {
        entry.frame.remove();
        this.frames.delete(image);
        continue;
      }
      this.positionEntry(entry);
    }
    if (this.hover.hoverImage) this.hover.position();
    if (this.frames.size > 0 || this.hover.hoverImage) this.ensureLoop();
  };
}
