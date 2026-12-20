import type { SiteRuleConfig } from './site-rules';

export const STRUCTURED_SELECTOR =
  'p,h1,h2,h3,h4,h5,h6,li,blockquote,td,figcaption';
export const BLOCK_MARKER_CLASS = 'my-immersive-trans';

const STRUCTURED_TAGS = new Set([
  'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE', 'TD', 'FIGCAPTION',
]);

const INLINE_TAGS = new Set([
  'A', 'ABBR', 'B', 'BDI', 'BDO', 'BR', 'CITE', 'CODE', 'DATA', 'DEL', 'DFN', 'EM',
  'FONT', 'I', 'INS', 'MARK', 'Q', 'S', 'SAMP', 'SMALL', 'SPAN', 'STRONG', 'SUB',
  'SUP', 'TIME', 'U', 'VAR', 'WBR', 'KBD',
]);

const BLOCK_DESCENDANT_SELECTOR = [
  'p', 'div', 'ul', 'ol', 'table', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'h4', 'h5',
  'h6', 'article', 'section', 'aside', 'nav', 'header', 'footer', 'figure', 'figcaption', 'li',
].join(',');

const BASE_EXCLUDED = [
  'code', 'pre', 'kbd', 'samp', 'script', 'style', 'noscript', 'template', 'svg', 'math',
  'canvas', 'video', 'audio', '.katex', '.katex-display', '.MathJax',
  'textarea', 'input', 'select', 'option',
  '[contenteditable="true"]', '[contenteditable=""]', '[contenteditable="plaintext-only"]',
  '[translate="no"]', '.notranslate', '[hidden]', '[aria-hidden="true"]',
  'nav', 'aside', '[role="navigation"]', '[role="complementary"]', '[role="menu"]',
  '[role="menubar"]', '[role="toolbar"]', '[role="tablist"]',
  `.${BLOCK_MARKER_CLASS}`,
].join(',');

export interface ExtractedBlock {
  element: HTMLElement;
  text: string;
  explicit: boolean;
}

export interface ExtractBlocksOptions {
  /** 强制整页：忽略正文根节点/站点白名单，仅保留安全与站点排除规则。 */
  fullPage?: boolean;
}

export function getExcludeSelector(rule?: SiteRuleConfig): string {
  if (!rule?.excludeSelectors?.length) return BASE_EXCLUDED;
  return `${BASE_EXCLUDED},${rule.excludeSelectors.join(',')}`;
}

export function normalizeText(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

export function extractElementText(element: HTMLElement, excludeSelector: string): string {
  const clone = element.cloneNode(true) as HTMLElement;
  for (const node of Array.from(clone.querySelectorAll(excludeSelector))) node.remove();
  for (const br of Array.from(clone.querySelectorAll('br'))) br.replaceWith(' ');
  return normalizeText(clone.textContent ?? '');
}

function hasCandidateAncestor(element: Element, root: Element, selector: string): boolean {
  const parent = element.parentElement;
  if (!parent) return false;
  const match = parent.closest(selector);
  return Boolean(match && root.contains(match));
}

export function hasBlockDescendant(element: HTMLElement, excludeSelector: string): boolean {
  return Array.from(element.querySelectorAll(BLOCK_DESCENDANT_SELECTOR)).some(
    (child) => !child.closest(excludeSelector),
  );
}

export function isPureInlineContainer(element: HTMLElement): boolean {
  for (const child of Array.from(element.children)) {
    if (!INLINE_TAGS.has(child.tagName)) return false;
  }
  return true;
}

function findGenericRoots(doc: Document): Element[] {
  const mainCandidates = Array.from(doc.querySelectorAll('main,[role="main"]'));
  if (mainCandidates.length > 0) {
    const largest = mainCandidates.reduce((best, candidate) =>
      (candidate.textContent?.length ?? 0) > (best.textContent?.length ?? 0) ? candidate : best,
    );
    return [largest];
  }
  const articles = Array.from(doc.querySelectorAll('article'));
  if (articles.length > 0) return articles;
  return doc.body ? [doc.body] : [];
}

export function meaningful(text: string, minimum: number): boolean {
  return text.length >= minimum && /\p{L}/u.test(text) && !/^https?:\/\/\S+$/i.test(text);
}

/**
 * 从文档中提取“最内层、可翻译”的文本块。
 * 只读原 DOM，不修改任何节点；译文注入由 TranslationController 负责。
 */
export function extractBlocks(
  doc: Document,
  rule?: SiteRuleConfig,
  options: ExtractBlocksOptions = {},
): ExtractedBlock[] {
  if (!doc.documentElement) return [];
  const fullPage = options.fullPage === true;
  const excludeSelector = getExcludeSelector(rule);
  const results = new Map<HTMLElement, ExtractedBlock>();
  const isExcluded = (element: Element): boolean => Boolean(element.closest(excludeSelector));

  const add = (element: HTMLElement, explicit: boolean) => {
    if (results.has(element) || isExcluded(element)) return;
    const text = extractElementText(element, excludeSelector);
    const structured = STRUCTURED_TAGS.has(element.tagName);
    const minimum = explicit ? 2 : structured ? 2 : 8;
    if (!meaningful(text, minimum)) return;
    results.set(element, { element, text, explicit });
  };

  // 1. 站点提供明确的白名单选择器时，只翻译这些候选；强制整页模式在此基础上继续扫描整页。
  if (rule?.includeSelectors?.length) {
    for (const selector of rule.includeSelectors) {
      for (const element of Array.from(doc.querySelectorAll(selector))) {
        if (element instanceof HTMLElement) add(element, true);
      }
    }
    if (!fullPage) return [...results.values()];
  }

  // 2. 选择内容根：站点规则优先，否则自动寻找主内容区。
  let roots: Element[] = [];
  if (fullPage) {
    roots = doc.body ? [doc.body] : [];
  } else {
    if (rule?.contentRoots?.length) {
      for (const selector of rule.contentRoots) {
        for (const element of Array.from(doc.querySelectorAll(selector))) {
          if (!isExcluded(element)) roots.push(element);
        }
      }
    }
    if (roots.length === 0) roots = findGenericRoots(doc);
  }

  // 3. 额外明确选择器（例如旧版 Reddit 标题的 a.title）。
  for (const selector of rule?.extraSelectors ?? []) {
    for (const element of Array.from(doc.querySelectorAll(selector))) {
      if (element instanceof HTMLElement) add(element, true);
    }
  }

  // 4. 在根节点内部收集通用候选块。
  for (const root of roots) {
    for (const element of Array.from(root.querySelectorAll(STRUCTURED_SELECTOR))) {
      if (!(element instanceof HTMLElement)) continue;
      if (results.has(element) || isExcluded(element)) continue;
      if (hasBlockDescendant(element, excludeSelector)) continue;
      add(element, false);
    }

    const pureCandidates = new Set<HTMLElement>();
    for (const element of Array.from(root.querySelectorAll('div,span'))) {
      if (!(element instanceof HTMLElement) || results.has(element)) continue;
      if (isExcluded(element) || hasCandidateAncestor(element, root, STRUCTURED_SELECTOR)) continue;
      if (!isPureInlineContainer(element) || hasBlockDescendant(element, excludeSelector)) continue;
      pureCandidates.add(element);
    }
    for (const element of pureCandidates) {
      let ancestor = element.parentElement;
      let nested = false;
      while (ancestor && root.contains(ancestor)) {
        if (pureCandidates.has(ancestor)) {
          nested = true;
          break;
        }
        ancestor = ancestor.parentElement;
      }
      if (nested) continue;
      const text = extractElementText(element, excludeSelector);
      if (meaningful(text, Math.max(8, rule?.minTextLength ?? 2))) add(element, false);
    }
  }
  return [...results.values()];
}
