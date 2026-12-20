/** 悬停在大图右上角的半透明「译」按钮（Shadow DOM 内部）。 */
export class HoverTranslateButton {
  readonly button: HTMLButtonElement;
  private image: HTMLImageElement | null = null;

  constructor(parent: ShadowRoot, onClick: (image: HTMLImageElement) => void) {
    this.button = document.createElement('button');
    this.button.type = 'button';
    this.button.className = 'hover-btn';
    this.button.textContent = '译';
    this.button.setAttribute('data-mit-img-hover', '');
    this.button.setAttribute('data-visible', 'false');
    this.button.setAttribute('aria-label', '翻译此图片');
    this.button.setAttribute('title', '翻译此图片');
    this.button.addEventListener('click', (event) => {
      event.preventDefault();
      if (this.image) onClick(this.image);
    });
    parent.appendChild(this.button);
  }

  get hoverImage(): HTMLImageElement | null {
    return this.image;
  }

  show(image: HTMLImageElement): void {
    this.image = image;
    this.button.setAttribute('data-visible', 'true');
    this.position();
  }

  hide(): void {
    this.image = null;
    this.button.setAttribute('data-visible', 'false');
  }

  /** 跟随图片位置；返回是否仍有悬停目标（图片可能暂时滚出视口）。 */
  position(): boolean {
    const image = this.image;
    if (!image || !image.isConnected) {
      this.hide();
      return false;
    }
    const rect = image.getBoundingClientRect();
    const visible =
      rect.width >= 2 &&
      rect.height >= 2 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth;
    if (!visible) {
      this.button.setAttribute('data-visible', 'false');
      return true;
    }
    const left = Math.min(window.innerWidth - 38, Math.max(4, rect.right - 38));
    const top = Math.min(window.innerHeight - 38, Math.max(4, rect.top + 8));
    this.button.style.left = `${left}px`;
    this.button.style.top = `${top}px`;
    this.button.setAttribute('data-visible', 'true');
    return true;
  }
}
