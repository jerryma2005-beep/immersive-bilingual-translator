/** 图片/漫画翻译覆盖层与悬停「译」按钮的 Shadow DOM 样式。 */
export const IMAGE_LAYER_CSS = `
:host {
  all: initial;
  position: fixed !important;
  inset: 0 !important;
  display: block !important;
  width: 100vw !important;
  height: 100vh !important;
  pointer-events: none !important;
  z-index: 2147483645 !important;
  contain: layout style;
  font-family: Roboto, "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif;
}
.layer { position: fixed; inset: 0; pointer-events: none; }
.frame {
  position: fixed;
  overflow: hidden;
  pointer-events: none;
  border-radius: 1px;
  display: none;
}
.frame canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  pointer-events: none;
  transition: opacity 0.12s ease;
}
.frame.is-loading canvas, .frame.is-error canvas { display: none; }
.frame.peek canvas { opacity: 0; }
.frame .pill {
  position: absolute;
  left: 50%;
  bottom: 10px;
  transform: translateX(-50%);
  max-width: calc(100% - 24px);
  padding: 4px 10px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.86);
  color: #fff;
  font-size: 12px;
  line-height: 1.4;
  text-align: center;
  white-space: normal;
  word-break: break-word;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
  pointer-events: none;
}
.frame.is-error .pill { background: rgba(127, 29, 29, 0.94); color: #fee2e2; }
.frame.is-ready .pill:empty { display: none; }
.frame .peek-btn, .frame .close-btn {
  position: absolute;
  top: 8px;
  height: 26px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.78);
  color: #fff;
  font: 600 11px/1 inherit;
  padding: 0 9px;
  cursor: pointer;
  opacity: 0.72;
  pointer-events: auto;
  transition: opacity 0.15s ease, background 0.15s ease;
}
.frame .peek-btn { left: 8px; display: none; }
.frame .close-btn { right: 8px; width: 26px; padding: 0; display: none; }
.frame.is-ready .peek-btn, .frame .close-btn { display: inline-flex; align-items: center; justify-content: center; }
.frame:hover .peek-btn, .frame:hover .close-btn, .frame .peek-btn:focus-visible, .frame .close-btn:focus-visible {
  opacity: 1;
}
.frame .peek-btn:hover, .frame .close-btn:hover { background: rgba(79, 70, 229, 0.92); }
.frame.is-loading .close-btn { display: inline-flex; }
:host(.show-original) .frame canvas,
:host(.show-original) .frame .peek-btn,
:host(.show-original) .frame .pill { opacity: 0 !important; pointer-events: none !important; }
.hover-btn {
  position: fixed;
  width: 30px;
  height: 30px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.32);
  background: rgba(15, 23, 42, 0.6);
  color: #fff;
  font: 700 15px/1 "Noto Sans SC", sans-serif;
  display: none;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 3px 10px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(2px);
  opacity: 0.86;
  transition: background 0.15s ease, opacity 0.15s ease, transform 0.15s ease;
}
.hover-btn[data-visible="true"] { display: flex; }
.hover-btn:hover { background: rgba(79, 70, 229, 0.92); opacity: 1; transform: scale(1.04); }
.hover-btn:focus-visible { outline: 2px solid #a5b4fc; outline-offset: 2px; }
`;
