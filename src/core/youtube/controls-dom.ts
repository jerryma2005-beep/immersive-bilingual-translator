import { CONTROL_CSS } from './controls-styles';
import {
  SUBTITLE_EXPORT_CHOICE_OPTIONS,
  SUBTITLE_FORMAT_OPTIONS,
} from './export-choices';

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

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export interface ControlsElements {
  host: HTMLElement;
  shadow: ShadowRoot;
  button: HTMLButtonElement;
  menu: HTMLElement;
  toggle: HTMLButtonElement;
  status: HTMLElement;
  trackSelect: HTMLSelectElement;
  retry: HTMLButtonElement;
  formatSelect: HTMLSelectElement;
  contentSelect: HTMLSelectElement;
  timestamps: HTMLInputElement;
  download: HTMLButtonElement;
  hint: HTMLElement;
}

function createButtonIcon(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  rect.setAttribute('x', '2.5');
  rect.setAttribute('y', '4.5');
  rect.setAttribute('width', '19');
  rect.setAttribute('height', '15');
  rect.setAttribute('rx', '3');
  rect.setAttribute('fill', 'none');
  rect.setAttribute('stroke', 'currentColor');
  rect.setAttribute('stroke-width', '1.6');
  const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  glyph.setAttribute('x', '12');
  glyph.setAttribute('y', '15.4');
  glyph.setAttribute('text-anchor', 'middle');
  glyph.setAttribute('font-size', '10.5');
  glyph.setAttribute('font-weight', '700');
  glyph.setAttribute('fill', 'currentColor');
  glyph.textContent = '译';
  svg.append(rect, glyph);
  return svg;
}

/** 构建控制按钮与菜单的 Shadow DOM 结构，不绑定业务事件。 */
export function createControlsDom(): ControlsElements {
  const host = document.createElement('my-immersive-yt-control');
  host.setAttribute('data-mit-yt-control', '');
  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = CONTROL_CSS;

  const button = el('button', 'yt-btn');
  button.type = 'button';
  button.setAttribute('aria-label', '沉浸式双语字幕');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('data-mit-yt-button', '');
  button.appendChild(createButtonIcon());

  const menu = el('div', 'menu');
  menu.setAttribute('role', 'dialog');
  menu.setAttribute('aria-label', 'YouTube 双语字幕菜单');
  menu.setAttribute('data-mit-yt-menu', '');
  menu.hidden = true;

  const head = el('div', 'menu-head');
  const toggle = el('button', 'switch');
  toggle.type = 'button';
  toggle.setAttribute('role', 'switch');
  toggle.setAttribute('aria-checked', 'false');
  toggle.setAttribute('aria-label', '开关双语字幕');
  toggle.setAttribute('data-mit-yt-toggle', '');
  toggle.appendChild(el('span', 'knob'));
  head.append(el('span', 'menu-title', '双语字幕'), toggle);

  const status = el('div', 'status');
  status.setAttribute('role', 'status');
  status.setAttribute('data-mit-yt-status', '');

  const trackRow = el('div', 'row');
  trackRow.append(el('span', 'row-label', '字幕轨道'));
  const trackSelect = el('select');
  trackSelect.setAttribute('aria-label', '选择字幕轨道');
  trackSelect.setAttribute('data-mit-yt-tracks', '');
  trackRow.appendChild(trackSelect);

  const retryRow = el('div', 'row');
  const retry = el('button', 'btn link', '重试加载 / 翻译');
  retry.type = 'button';
  retry.setAttribute('data-mit-yt-retry', '');
  retry.hidden = true;
  retryRow.appendChild(retry);

  const section = el('div', 'section');
  section.append(el('div', 'section-title', '下载字幕'));

  const formatRow = el('div', 'row');
  formatRow.append(el('span', 'row-label', '格式'));
  const formatSelect = el('select');
  formatSelect.setAttribute('aria-label', '字幕导出格式');
  formatSelect.setAttribute('data-mit-yt-format', '');
  for (const option of SUBTITLE_FORMAT_OPTIONS) {
    formatSelect.add(new Option(option.label, option.value));
  }
  formatRow.appendChild(formatSelect);

  const contentRow = el('div', 'row');
  contentRow.append(el('span', 'row-label', '内容'));
  const contentSelect = el('select');
  contentSelect.setAttribute('aria-label', '字幕导出内容');
  contentSelect.setAttribute('data-mit-yt-content', '');
  for (const option of SUBTITLE_EXPORT_CHOICE_OPTIONS) {
    contentSelect.add(new Option(option.label, option.value));
  }
  contentRow.appendChild(contentSelect);

  const checkRow = el('label', 'check-row');
  const timestamps = el('input');
  timestamps.type = 'checkbox';
  timestamps.setAttribute('data-mit-yt-timestamps', '');
  checkRow.append(timestamps, el('span', '', 'TXT 带时间戳 [HH:MM:SS]'));

  const actionsRow = el('div', 'actions');
  const download = el('button', 'btn primary', '下载字幕');
  download.type = 'button';
  download.setAttribute('data-mit-yt-download', '');
  actionsRow.appendChild(download);
  const hint = el('div', 'hint');
  hint.setAttribute('data-mit-yt-hint', '');
  section.append(formatRow, contentRow, checkRow, actionsRow, hint);

  menu.append(head, status, trackRow, retryRow, section);
  shadow.append(styleEl, button, menu);
  for (const type of ISOLATED_EVENTS) {
    shadow.addEventListener(type, (event) => event.stopPropagation());
  }
  return {
    host,
    shadow,
    button,
    menu,
    toggle,
    status,
    trackSelect,
    retry,
    formatSelect,
    contentSelect,
    timestamps,
    download,
    hint,
  };
}
