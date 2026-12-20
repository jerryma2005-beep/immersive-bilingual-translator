import type { DisplayMode, EngineId, PublicSettings, StyleSettings } from '@/src/types/settings';
import type { ManagedItem } from './controller-types';
import {
  applyTranslationTheme,
  createTranslationElement,
  setOriginalHidden,
  setTranslationVisible,
} from './renderer';

export function refreshItemsTheme(items: Iterable<ManagedItem>, style: StyleSettings): void {
  for (const item of items) {
    if (item.node) applyTranslationTheme(item.node, style);
  }
}

export function updateItemVisibility(
  item: ManagedItem,
  active: boolean,
  displayMode: DisplayMode,
): void {
  const hideOriginal =
    active && displayMode === 'translated' && item.status === 'done' && item.node !== null;
  setOriginalHidden(item.element, item.savedDisplay, hideOriginal);
  if (item.node) setTranslationVisible(item.node, active && item.status === 'done');
}

export function updateAllVisibility(
  items: Iterable<ManagedItem>,
  active: boolean,
  displayMode: DisplayMode,
): void {
  for (const item of items) updateItemVisibility(item, active, displayMode);
}

/** 将译文节点放到宿主页面中与原文对应的位置（列表/单元格内追加，其余紧随原文）。 */
export function mountTranslationNode(element: HTMLElement, node: HTMLElement): void {
  // Reddit 等 Web Components 使用命名 slot 投影子节点；译文节点需跟随原文所在的 slot。
  const slot = element.getAttribute('slot');
  if (slot) node.setAttribute('slot', slot);
  const tag = element.tagName;
  if (tag === 'LI' || tag === 'TD' || tag === 'TH') {
    element.appendChild(node);
  } else if (element.parentElement) {
    element.parentElement.insertBefore(node, element.nextSibling);
  }
}

export function renderItemTranslation(
  item: ManagedItem,
  text: string,
  engine: EngineId,
  settings: PublicSettings,
): void {
  if (!item.node) {
    const node = createTranslationElement(text, settings.style);
    node.dataset.mitEngine = engine;
    item.node = node;
    mountTranslationNode(item.element, node);
  } else {
    item.node.textContent = text;
    item.node.dataset.mitEngine = engine;
    applyTranslationTheme(item.node, settings.style);
  }
  updateItemVisibility(item, true, settings.displayMode);
}
