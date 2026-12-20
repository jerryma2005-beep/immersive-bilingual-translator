export type MeasureText = (text: string, fontSize: number) => number;

export interface TextFitOptions {
  maxFontSize?: number;
  minFontSize?: number;
}

export interface HorizontalTextLayout {
  fontSize: number;
  lines: string[];
}

export interface VerticalTextLayout {
  fontSize: number;
  columns: string[][];
}

const CJK_OR_PUNCT = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

function tokenize(text: string): string[] {
  const tokens: string[] = [];
  let buffer = '';
  const flush = () => {
    if (buffer) {
      tokens.push(buffer);
      buffer = '';
    }
  };
  for (const char of Array.from(text)) {
    if (/\s/.test(char)) {
      flush();
      tokens.push(' ');
    } else if (CJK_OR_PUNCT.test(char)) {
      flush();
      tokens.push(char);
    } else {
      buffer += char;
    }
  }
  flush();
  return tokens;
}

/** 贪心折行：CJK 按字断行、拉丁按词优先（超长单词再按字符拆），返回 null 表示单字符都放不下。 */
export function wrapHorizontalLines(
  text: string,
  maxWidth: number,
  fontSize: number,
  measure: MeasureText,
): string[] | null {
  if (maxWidth <= 0) return null;
  const tokens = tokenize(text);
  const lines: string[] = [];
  let current = '';
  for (const token of tokens) {
    if (token === ' ') {
      if (current && !current.endsWith(' ')) current += ' ';
      continue;
    }
    const candidate = current + token;
    if (measure(candidate, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current.trim()) {
      lines.push(current.trimEnd());
      current = '';
    }
    if (measure(token, fontSize) <= maxWidth) {
      current = token;
      continue;
    }
    for (const char of Array.from(token)) {
      if (current && measure(current + char, fontSize) > maxWidth) {
        lines.push(current);
        current = char;
      } else {
        current += char;
      }
      if (measure(current, fontSize) > maxWidth) return null;
    }
  }
  if (current.trim()) lines.push(current.trimEnd());
  return lines.length > 0 ? lines : null;
}

/** 竖排：去空白后按列自上而下排字，列按从右到左绘制（返回时第 0 列是最右列）。 */
export function layoutVerticalColumns(
  text: string,
  maxWidth: number,
  maxHeight: number,
  fontSize: number,
): string[][] | null {
  const chars = Array.from(text.replace(/\s+/g, ''));
  if (chars.length === 0) return null;
  const columnHeight = fontSize * 1.04;
  const columnWidth = fontSize * 1.08;
  const perColumn = Math.floor(maxHeight / columnHeight);
  if (perColumn < 1) return null;
  const columns: string[][] = [];
  for (let index = 0; index < chars.length; index += perColumn) {
    columns.push(chars.slice(index, index + perColumn));
  }
  if (columns.length * columnWidth > maxWidth) return null;
  return columns;
}

function bounds(boxWidth: number, boxHeight: number): { width: number; height: number } {
  return { width: Math.max(0, boxWidth * 0.92), height: Math.max(0, boxHeight * 0.9) };
}

/** 二分查找 bbox 内不溢出的最大横排字号（最小 6px；极端长文本仍放不下时由调用方裁剪区域）。 */
export function fitHorizontalText(
  text: string,
  boxWidth: number,
  boxHeight: number,
  measure: MeasureText,
  options: TextFitOptions = {},
): HorizontalTextLayout {
  const { width, height } = bounds(boxWidth, boxHeight);
  const minFont = Math.max(4, options.minFontSize ?? 6);
  const maxFont = Math.max(minFont, Math.min(Math.floor(boxHeight), options.maxFontSize ?? 96));
  let best: HorizontalTextLayout | null = null;
  let low = minFont;
  let high = maxFont;
  while (low <= high) {
    const size = (low + high) >> 1;
    const lines = wrapHorizontalLines(text, width, size, measure);
    const fits = Boolean(lines && lines.length * size * 1.18 <= height);
    if (fits && lines) {
      best = { fontSize: size, lines };
      low = size + 1;
    } else {
      high = size - 1;
    }
  }
  if (best) return best;
  const lines = wrapHorizontalLines(text, width, minFont, measure) ?? [text];
  return { fontSize: minFont, lines };
}

/** 二分查找 bbox 内不溢出的最大竖排字号。 */
export function fitVerticalText(
  text: string,
  boxWidth: number,
  boxHeight: number,
  options: TextFitOptions = {},
): VerticalTextLayout {
  const { width, height } = bounds(boxWidth, boxHeight);
  const minFont = Math.max(4, options.minFontSize ?? 6);
  const maxFont = Math.max(minFont, Math.min(Math.floor(boxWidth), options.maxFontSize ?? 96));
  let best: VerticalTextLayout | null = null;
  let low = minFont;
  let high = maxFont;
  while (low <= high) {
    const size = (low + high) >> 1;
    const columns = layoutVerticalColumns(text, width, height, size);
    if (columns) {
      best = { fontSize: size, columns };
      low = size + 1;
    } else {
      high = size - 1;
    }
  }
  if (best) return best;
  const columns = layoutVerticalColumns(text, width, height, minFont) ?? [Array.from(text.replace(/\s+/g, ''))];
  return { fontSize: minFont, columns };
}
