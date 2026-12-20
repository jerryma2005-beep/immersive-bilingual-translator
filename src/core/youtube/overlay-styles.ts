/** 播放器字幕层 Shadow DOM 样式（不依赖宿主 Tailwind）。 */
export const OVERLAY_CSS = `
:host {
  all: initial;
  position: absolute;
  inset: 0;
  display: block;
  pointer-events: none;
  z-index: 59;
  contain: layout style;
}
.caption {
  position: absolute;
  left: 50%;
  bottom: var(--mit-bottom, 12%);
  transform: translateX(-50%);
  max-width: min(92%, 1280px);
  width: max-content;
  box-sizing: border-box;
  display: flex;
  flex-direction: var(--mit-direction, column);
  align-items: center;
  gap: 2px;
  padding: 4px 14px 6px;
  border-radius: 8px;
  background: rgba(0, 0, 0, var(--mit-bg, 0.55));
  font-family: "YouTube Noto", Roboto, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
  font-size: var(--mit-font-size, 20px);
  font-weight: 500;
  line-height: 1.35;
  text-align: center;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.9), 0 0 4px rgba(0, 0, 0, 0.55);
  pointer-events: auto;
  cursor: grab;
  user-select: none;
  -webkit-user-select: none;
  touch-action: none;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.caption[hidden] { display: none; }
.caption.dragging { cursor: grabbing; }
.caption .line { max-width: 100%; }
.caption .line:empty { display: none; }
`;
