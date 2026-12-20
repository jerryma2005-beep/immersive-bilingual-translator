export interface FrameEntry {
  image: HTMLImageElement;
  frame: HTMLDivElement;
  canvas: HTMLCanvasElement;
  pill: HTMLDivElement;
  peekButton: HTMLButtonElement;
  closeButton: HTMLButtonElement;
  state: 'loading' | 'ready' | 'error';
  token: number;
}

/** 创建单张图片的覆盖层 DOM（Canvas + 状态 pill + 原图透视/关闭按钮）并绑定按钮交互。 */
export function createFrameEntry(
  image: HTMLImageElement,
  onClose: (image: HTMLImageElement) => void,
): FrameEntry {
  const frame = document.createElement('div');
  frame.className = 'frame';
  frame.setAttribute('data-mit-img-frame', '');
  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-mit-img-canvas', '');
  const pill = document.createElement('div');
  pill.className = 'pill';
  pill.setAttribute('data-mit-img-status', '');
  pill.setAttribute('role', 'status');
  const peekButton = document.createElement('button');
  peekButton.type = 'button';
  peekButton.className = 'peek-btn';
  peekButton.textContent = '原图';
  peekButton.setAttribute('data-mit-img-peek', '');
  peekButton.setAttribute('aria-label', '悬停查看原图');
  peekButton.title = '悬停查看原图';
  const closeButton = document.createElement('button');
  closeButton.type = 'button';
  closeButton.className = 'close-btn';
  closeButton.textContent = '×';
  closeButton.setAttribute('data-mit-img-close', '');
  closeButton.setAttribute('aria-label', '关闭图片翻译');
  closeButton.title = '关闭图片翻译';
  frame.append(canvas, pill, peekButton, closeButton);
  const entry: FrameEntry = {
    image,
    frame,
    canvas,
    pill,
    peekButton,
    closeButton,
    state: 'loading',
    token: 0,
  };
  const showPeek = (): void => frame.classList.add('peek');
  const hidePeek = (): void => frame.classList.remove('peek');
  peekButton.addEventListener('pointerenter', showPeek);
  peekButton.addEventListener('pointerleave', hidePeek);
  peekButton.addEventListener('pointercancel', hidePeek);
  peekButton.addEventListener('focus', showPeek);
  peekButton.addEventListener('blur', hidePeek);
  closeButton.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    onClose(image);
  });
  return entry;
}
