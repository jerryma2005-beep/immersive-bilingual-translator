const CAPTION_SELECTORS = ['.ytp-caption-window-container', '.ytp-caption-window'].join(',');

/**
 * 接管原生字幕显示：只对播放器内原生字幕节点设置内联 display:none（可无损恢复），
 * 不向宿主 <head> 注入任何全局样式；YouTube 动态重建字幕容器时由 MutationObserver 再次隐藏。
 */
export class NativeCaptionHider {
  private player: HTMLElement | null = null;
  private observer: MutationObserver | null = null;
  private readonly originals = new WeakMap<HTMLElement, string>();
  private readonly tracked = new Set<HTMLElement>();

  start(player: HTMLElement): void {
    if (this.player === player && this.observer) return;
    this.stop();
    this.player = player;
    this.hideAll();
    this.observer = new MutationObserver(() => this.hideAll());
    this.observer.observe(player, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
    });
  }

  stop(): void {
    this.observer?.disconnect();
    this.observer = null;
    for (const element of this.tracked) {
      const original = this.originals.get(element);
      if (original !== undefined) element.style.display = original;
      this.originals.delete(element);
    }
    this.tracked.clear();
    this.player = null;
  }

  dispose(): void {
    this.stop();
  }

  private hideAll(): void {
    if (!this.player) return;
    const nodes = this.player.querySelectorAll<HTMLElement>(CAPTION_SELECTORS);
    for (const element of nodes) {
      if (!this.originals.has(element)) {
        this.originals.set(element, element.style.display);
        this.tracked.add(element);
      }
      if (element.style.display !== 'none') element.style.display = 'none';
    }
  }
}
