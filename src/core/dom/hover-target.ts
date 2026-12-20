import {
  STRUCTURED_SELECTOR,
  extractElementText,
  getExcludeSelector,
  hasBlockDescendant,
  isPureInlineContainer,
  meaningful,
  type ExtractedBlock,
} from './extractor';
import type { SiteRuleConfig } from './site-rules';

/** 悬浮球/控制面板位于 Shadow DOM，事件目标会被重定向到这个宿主节点。 */
const EXTENSION_UI_SELECTOR = 'my-immersive-root';

/**
 * 根据鼠标下的最内层元素定位“当前单段”，候选规则与 extractBlocks 保持一致。
 * 排除区、可编辑区、插件自身 UI 与译文节点一律返回 null。
 */
export function findHoverBlock(
  target: EventTarget | null,
  rule?: SiteRuleConfig,
): ExtractedBlock | null {
  if (!(target instanceof Element) || !target.isConnected) return null;
  if (target.closest(EXTENSION_UI_SELECTOR)) return null;

  const excludeSelector = getExcludeSelector(rule);
  if (target.closest(excludeSelector)) return null;

  const structured = target.closest(STRUCTURED_SELECTOR);
  if (structured instanceof HTMLElement) {
    if (hasBlockDescendant(structured, excludeSelector)) return null;
    const text = extractElementText(structured, excludeSelector);
    return meaningful(text, 2)
      ? { element: structured, text, explicit: false }
      : null;
  }

  // 纯文本 div/span：向上找到最外层仍只包含行内内容的容器，和通用提取结果一致。
  let best: HTMLElement | null = null;
  let current: HTMLElement | null = target instanceof HTMLElement ? target : target.parentElement;
  const minimum = Math.max(8, rule?.minTextLength ?? 2);
  while (current && current !== document.body && current !== document.documentElement) {
    if (current.matches('div,span')) {
      if (!isPureInlineContainer(current) || hasBlockDescendant(current, excludeSelector)) {
        if (best) break;
      } else {
        const text = extractElementText(current, excludeSelector);
        if (meaningful(text, minimum)) best = current;
      }
    } else if (best) {
      break;
    }
    current = current.parentElement;
  }
  if (!best) return null;
  return { element: best, text: extractElementText(best, excludeSelector), explicit: false };
}
