import type { RawPdfLine, RawPdfPage } from './extract-lines';
import { bodyFontSizeOf } from './paragraph-geometry';

export type LineLockReason = 'formula' | 'header-footer' | 'page-number';
export type LockedLines = Map<RawPdfLine, LineLockReason>;

const PAGE_NUMBER_PATTERN =
  /^(?:[-–—]\s*)?(?:page\s*|p\.\s*)?(?:\d{1,4}|[ivxlcdm]{1,8})(?:\s*(?:of|\/)\s*\d{1,4})?(?:\s*[-–—])?$/i;
const MATH_FONT_PATTERN =
  /math|symbol|stix|cambria|cmsy|cmmi|cmr|cmex|msam|msbm|euclid|latinmodern|lmroman/i;
const MATH_SYMBOLS = /[∑∫∏∮√∛≤≥≈≠∞∂∆∇±×÷∈∉⊂⊃∪∩∀∃→←↔⇒⇔αβγδεζηθκλμνξπρστφχψωΓΔΘΛΞΠΣΦΨΩ]/g;
const MATH_OPERATORS = /[=<>+*/^_]/g;
const COMMON_WORDS =
  /\b(the|and|of|to|in|is|are|for|with|from|that|this|these|those|by|on|as|at|be|or|an|a)\b/i;

/** 纯数字/罗马数字页码（含 Page 1 of 3、- 1 - 等常见形式）。 */
export function isPageNumberText(text: string): boolean {
  return PAGE_NUMBER_PATTERN.test(text.trim());
}

/** 通过字体特征与数学符号/运算符密度识别应保持原样的公式行。 */
export function isFormulaLine(line: RawPdfLine): boolean {
  const text = line.text.trim();
  if (!text) return false;
  if (line.fontFamilies.some((family) => MATH_FONT_PATTERN.test(family))) return true;

  const symbols = text.match(MATH_SYMBOLS)?.length ?? 0;
  const operators = text.match(MATH_OPERATORS)?.length ?? 0;
  if (symbols >= 2) return true;
  if (symbols >= 1 && operators >= 1 && text.length <= 160) return true;

  const wordCount = text.split(/\s+/).filter(Boolean).length;
  const looksLikeExpression =
    operators >= 2 &&
    /[=^]/.test(text) &&
    text.length <= 160 &&
    wordCount <= 12 &&
    !COMMON_WORDS.test(text);
  if (looksLikeExpression) return true;

  // 纯符号/数字/变量组成的短行（例如 "x_i = α + β"）也按公式保护。
  return (
    operators >= 1 &&
    /^[\d\sA-Za-zα-ωΑ-Ω+\-*/=^_().,;:'|[\]{}<>]+$/.test(text) &&
    !COMMON_WORDS.test(text) &&
    wordCount <= 3 &&
    text.length <= 60
  );
}

function isInFurnitureBand(line: RawPdfLine, page: RawPdfPage): boolean {
  const top = line.y;
  const bottom = line.y + line.height;
  return top <= page.height * 0.065 || bottom >= page.height * 0.935;
}

function furnitureKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/\d+/g, '#')
    .replace(/[\s\-–—_]+/g, ' ')
    .trim();
}

/**
 * 给每一行打上锁定标记：
 * - formula：数学公式（字体或文本特征）
 * - page-number：页码/纯数字编号
 * - header-footer：页面顶部/底部短行，或跨页重复的页眉页脚
 * 不修改输入对象；调用方按 Map 查询。
 */
export function classifyLines(pages: RawPdfPage[]): LockedLines {
  const locked: LockedLines = new Map();

  // 跨页重复的页眉页脚：忽略页码数字后，同一文本出现在至少一半页面。
  const repeatedPages = new Map<string, Set<number>>();
  for (const page of pages) {
    for (const line of page.lines) {
      if (!isInFurnitureBand(line, page)) continue;
      const key = furnitureKey(line.text);
      if (!key || key.length > 120) continue;
      const set = repeatedPages.get(key) ?? new Set<number>();
      set.add(page.index);
      repeatedPages.set(key, set);
    }
  }
  const minRepeatPages = Math.max(2, Math.ceil(pages.length * 0.5));

  for (const page of pages) {
    const bodyFontSize = bodyFontSizeOf(page.lines);
    for (const line of page.lines) {
      const text = line.text.trim();
      if (!text) continue;
      const inBand = isInFurnitureBand(line, page);
      if (isPageNumberText(text) && (inBand || text.length <= 4 || /^page\b/i.test(text))) {
        locked.set(line, 'page-number');
        continue;
      }
      if (isFormulaLine(line)) {
        locked.set(line, 'formula');
        continue;
      }
      if (!inBand) continue;
      const key = furnitureKey(text);
      const repeated = (repeatedPages.get(key)?.size ?? 0) >= minRepeatPages;
      // 仅凭“位于顶部/底部边带 + 短句”会误伤紧贴页面下缘的正文最后一行（Apple 白皮书即如此）。
      // 单页边带文本还必须是明显小于正文的页眉/页脚字号；跨页重复文本仍可直接判定。
      if (repeated || (text.length <= 160 && line.fontSize <= bodyFontSize * 0.88)) {
        locked.set(line, 'header-footer');
      }
    }
  }
  return locked;
}
