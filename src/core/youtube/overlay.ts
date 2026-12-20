import type {
  SubtitleDisplayCue,
  SubtitleOrder,
} from '@/src/types/youtube';
import { OVERLAY_CSS } from './overlay-styles';
import { findActiveCue } from './timeline';

export interface SubtitleLayerStyle {
  subtitleOrder: SubtitleOrder;
  fontSize: number;
  originalColor: string;
  translationColor: string;
  backgroundOpacity: number;
  offsetPercent: number;
}

const ISOLATED_EVENTS = [
  'pointerdown',
  'pointerup',
  'pointermove',
  'mousedown',
  'mouseup',
  'click',
  'dblclick',
  'contextmenu',
  'wheel',
  'touchstart',
  'touchend',
  'touchmove',
  'keydown',
  'keyup',
  'keypress',
];


interface DragState {
  pointerId: number;
  startY: number;
  startOffsetPercent: number;
  lastOffsetPercent: number;
}

/**
 * 播放器内独立字幕层：挂载在 .html5-video-player 内的自定义元素 + Shadow DOM。
 * 只负责展示当前 cue、样式、拖拽位置和 rAF 时间同步，不参与网络/翻译逻辑。
 */
export class SubtitleOverlay {
  private host: HTMLElement | null = null;
  private caption: HTMLElement | null = null;
  private originalEl: HTMLElement | null = null;
  private translationEl: HTMLElement | null = null;
  private player: HTMLElement | null = null;
  private cues: readonly SubtitleDisplayCue[] = [];
  private style: SubtitleLayerStyle | null = null;
  private currentOffsetPercent = 12;
  private frameHandle = 0;
  private drag: DragState | null = null;
  private lastKey = '';

  constructor(private readonly onOffsetCommit: (percent: number) => void) {}

  mount(player: HTMLElement, style: SubtitleLayerStyle): void {
    this.style = style;
    if (!this.host) this.createHost();
    const host = this.host;
    if (!host) return;
    if (host.parentElement !== player) player.appendChild(host);
    this.player = player;
    this.applyStyle(style);
    if (!this.frameHandle) {
      this.frameHandle = window.requestAnimationFrame(this.tick);
    }
  }

  setCues(cues: readonly SubtitleDisplayCue[]): void {
    this.cues = cues;
    this.lastKey = '';
    this.updateFrame();
  }

  applyStyle(style: SubtitleLayerStyle): void {
    this.style = style;
    const caption = this.caption;
    if (!caption) return;
    caption.style.setProperty('--mit-font-size', `${style.fontSize}px`);
    caption.style.setProperty('--mit-bg', String(style.backgroundOpacity));
    caption.style.setProperty(
      '--mit-direction',
      style.subtitleOrder === 'original-first' ? 'column' : 'column-reverse',
    );
    if (!this.drag) {
      this.currentOffsetPercent = style.offsetPercent;
      caption.style.setProperty('--mit-bottom', `${style.offsetPercent}%`);
    }
    if (this.originalEl) this.originalEl.style.color = style.originalColor;
    if (this.translationEl) this.translationEl.style.color = style.translationColor;
  }

  unmount(): void {
    if (this.frameHandle) {
      window.cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }
    this.drag = null;
    this.show(null);
    this.host?.remove();
    this.player = null;
  }

  dispose(): void {
    this.unmount();
    this.cues = [];
    this.host = null;
    this.caption = null;
    this.originalEl = null;
    this.translationEl = null;
  }

  private createHost(): void {
    const host = document.createElement('my-immersive-yt-subtitles');
    host.setAttribute('data-mit-yt-subtitles', '');
    const shadow = host.attachShadow({ mode: 'open' });
    const styleEl = document.createElement('style');
    styleEl.textContent = OVERLAY_CSS;
    const caption = document.createElement('div');
    caption.className = 'caption';
    caption.setAttribute('data-mit-yt-caption', '');
    caption.hidden = true;
    const original = document.createElement('div');
    original.className = 'line original';
    original.setAttribute('data-mit-yt-original', '');
    const translation = document.createElement('div');
    translation.className = 'line translation';
    translation.setAttribute('data-mit-yt-translation', '');
    caption.append(original, translation);
    shadow.append(styleEl, caption);
    for (const type of ISOLATED_EVENTS) {
      shadow.addEventListener(type, (event) => event.stopPropagation());
    }
    caption.addEventListener('pointerdown', this.onPointerDown);
    caption.addEventListener('pointermove', this.onPointerMove);
    caption.addEventListener('pointerup', this.onPointerEnd);
    caption.addEventListener('pointercancel', this.onPointerEnd);
    this.host = host;
    this.caption = caption;
    this.originalEl = original;
    this.translationEl = translation;
    if (this.style) this.applyStyle(this.style);
  }

  private show(cue: SubtitleDisplayCue | null): void {
    const caption = this.caption;
    const originalEl = this.originalEl;
    const translationEl = this.translationEl;
    if (!caption || !originalEl || !translationEl) return;
    if (!cue || (!cue.text && !cue.translation)) {
      if (!caption.hidden) caption.hidden = true;
      this.lastKey = '';
      return;
    }
    const key = `${cue.startMs}|${cue.text}|${cue.translation}`;
    if (key === this.lastKey) return;
    this.lastKey = key;
    originalEl.textContent = cue.text;
    translationEl.textContent = cue.translation;
    caption.hidden = false;
  }

  private updateFrame(): void {
    if (!this.player || !this.host) return;
    const video = this.player.querySelector('video');
    if (!video) {
      this.show(null);
      return;
    }
    const timeMs = video.currentTime * 1000;
    this.show(findActiveCue(this.cues, timeMs));
  }

  private readonly tick = (): void => {
    this.frameHandle = window.requestAnimationFrame(this.tick);
    this.updateFrame();
  };

  private readonly onPointerDown = (event: PointerEvent): void => {
    if (event.button !== 0 || !this.caption || this.caption.hidden) return;
    event.preventDefault();
    this.drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startOffsetPercent: this.currentOffsetPercent,
      lastOffsetPercent: this.currentOffsetPercent,
    };
    this.caption.classList.add('dragging');
    this.caption.setPointerCapture(event.pointerId);
  };

  private readonly onPointerMove = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId || !this.player || !this.caption) return;
    const height = this.player.getBoundingClientRect().height;
    if (height <= 0) return;
    const deltaPercent = ((event.clientY - drag.startY) / height) * 100;
    const next = Math.min(70, Math.max(2, drag.startOffsetPercent - deltaPercent));
    drag.lastOffsetPercent = Math.round(next * 10) / 10;
    this.currentOffsetPercent = drag.lastOffsetPercent;
    this.caption.style.setProperty('--mit-bottom', `${drag.lastOffsetPercent}%`);
  };

  private readonly onPointerEnd = (event: PointerEvent): void => {
    const drag = this.drag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    this.drag = null;
    if (this.caption) {
      this.caption.classList.remove('dragging');
      if (this.caption.hasPointerCapture(event.pointerId)) {
        this.caption.releasePointerCapture(event.pointerId);
      }
    }
    if (Math.abs(drag.lastOffsetPercent - drag.startOffsetPercent) > 0.05) {
      this.onOffsetCommit(drag.lastOffsetPercent);
    }
  };
}
