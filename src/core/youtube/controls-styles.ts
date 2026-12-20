/** 播放器控制栏按钮与字幕菜单的 Shadow DOM 样式（不依赖宿主 Tailwind）。 */
export const CONTROL_CSS = `
:host {
  all: initial;
  position: relative;
  display: flex;
  align-items: center;
  align-self: stretch;
  height: 100%;
  width: 48px;
  flex: 0 0 48px;
  font-family: Roboto, "Noto Sans SC", "PingFang SC", Arial, sans-serif;
}
* { box-sizing: border-box; }
.yt-btn {
  width: 48px;
  height: 100%;
  min-height: 36px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #fff;
  opacity: 0.9;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  outline: none;
  transition: opacity 0.15s ease;
}
.yt-btn:hover, .yt-btn:focus-visible { opacity: 1; }
.yt-btn:focus-visible { box-shadow: inset 0 0 0 2px rgba(255,255,255,.65); border-radius: 4px; }
.yt-btn svg { width: 27px; height: 27px; display: block; filter: drop-shadow(0 1px 1px rgba(0,0,0,.5)); }
.yt-btn[aria-pressed="true"] { color: #7dd3fc; }
.menu {
  position: absolute;
  right: 0;
  bottom: calc(100% + 10px);
  width: 304px;
  max-width: calc(100vw - 24px);
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(255,255,255,.14);
  background: rgba(28, 28, 28, .98);
  color: #fff;
  box-shadow: 0 14px 40px rgba(0,0,0,.55);
  font-size: 12px;
  line-height: 1.45;
  z-index: 9999;
}
.menu[hidden], [hidden] { display: none !important; }
.menu-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.menu-title { font-size: 13px; font-weight: 600; letter-spacing: .01em; }
.switch {
  position: relative;
  width: 38px;
  height: 22px;
  border: 0;
  border-radius: 999px;
  background: rgba(255,255,255,.24);
  cursor: pointer;
  padding: 0;
  transition: background .15s ease;
  flex: 0 0 auto;
}
.switch[aria-checked="true"] { background: #38bdf8; }
.switch .knob {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #fff;
  transition: transform .15s ease;
}
.switch[aria-checked="true"] .knob { transform: translateX(16px); }
.status { margin-top: 6px; color: rgba(255,255,255,.66); font-size: 11px; white-space: pre-wrap; word-break: break-word; }
.status.error { color: #fca5a5; }
.row { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.row-label { flex: 0 0 58px; color: rgba(255,255,255,.6); font-size: 11px; }
select {
  flex: 1;
  min-width: 0;
  height: 30px;
  border-radius: 7px;
  border: 1px solid rgba(255,255,255,.18);
  background: #181818;
  color: #fff;
  padding: 0 6px;
  font-size: 11.5px;
  outline: none;
}
select:focus-visible { border-color: #38bdf8; }
select:disabled { opacity: .5; }
.section { margin-top: 12px; padding-top: 10px; border-top: 1px solid rgba(255,255,255,.1); }
.section-title { font-size: 11px; font-weight: 600; color: rgba(255,255,255,.82); margin-bottom: 2px; }
.check-row { display: flex; align-items: center; gap: 6px; margin-top: 8px; color: rgba(255,255,255,.7); font-size: 11px; }
.check-row input { accent-color: #38bdf8; margin: 0; }
.actions { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
.btn {
  height: 30px;
  border-radius: 7px;
  border: 1px solid rgba(255,255,255,.2);
  background: rgba(255,255,255,.08);
  color: #fff;
  padding: 0 12px;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}
.btn.primary { flex: 1; background: #38bdf8; border-color: #38bdf8; color: #082f49; }
.btn:hover:not(:disabled) { filter: brightness(1.08); }
.btn:disabled { opacity: .42; cursor: not-allowed; }
.btn.link { height: auto; padding: 0; border: 0; background: transparent; color: #7dd3fc; font-weight: 500; font-size: 11px; }
.hint { margin-top: 6px; color: rgba(255,255,255,.46); font-size: 10.5px; }
`;
