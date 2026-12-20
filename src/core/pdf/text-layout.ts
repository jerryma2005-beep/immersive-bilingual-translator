import type { PDFFont } from 'pdf-lib';

const TOKEN_PATTERN =
  /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]|[^\s\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]+|\s+/gu;

/** 把字体子集不支持的字符换成可显示占位符，避免 embedFont 编码时抛错。 */
export function sanitizeForFont(text: string, characterSet: ReadonlySet<number>): string {
  const fallback = characterSet.has(0x25a1) ? '□' : characterSet.has(0x3f) ? '?' : '';
  const normalized = text.replace(/\r\n?/g, '\n');
  return Array.from(normalized)
    .map((char) => {
      if (char === '\n' || char === ' ') return char;
      const codePoint = char.codePointAt(0);
      if (codePoint !== undefined && characterSet.has(codePoint)) return char;
      return fallback || '?';
    })
    .join('');
}

function measure(font: PDFFont, text: string, fontSize: number): number {
  if (!text) return 0;
  try {
    return font.widthOfTextAtSize(text, fontSize);
  } catch {
    // 调用方通常已经 sanitize；若个别字形仍无法测量，用估算值保证排版继续。
    return text.length * fontSize * 0.6;
  }
}

/** 按 PDF 文本框宽度折行：拉丁文尽量在词边界，中文/CJK 可按字断开，保留显式换行。 */
export function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const lines: string[] = [];
  const safeWidth = Math.max(1, maxWidth);
  const paragraphs = text.split('\n');
  for (const paragraph of paragraphs) {
    const tokens = paragraph.match(TOKEN_PATTERN) ?? [];
    let line = '';
    let pendingSpace = false;
    const flush = (): void => {
      if (line.trim()) lines.push(line.trimEnd());
      line = '';
      pendingSpace = false;
    };
    for (const token of tokens) {
      if (/^\s+$/.test(token)) {
        if (line) pendingSpace = true;
        continue;
      }
      let piece = `${line && pendingSpace ? ' ' : ''}${token}`;
      pendingSpace = false;
      if (measure(font, line + piece, fontSize) <= safeWidth) {
        line += piece;
        continue;
      }
      if (line) {
        flush();
        piece = token;
      }
      if (measure(font, piece, fontSize) <= safeWidth) {
        line = piece;
        continue;
      }
      // 单个词超出整行宽度（超长 URL/英文单词）：退化为逐字符断行。
      for (const char of Array.from(token)) {
        if (line && measure(font, line + char, fontSize) > safeWidth) {
          lines.push(line.trimEnd());
          line = char;
        } else {
          line += char;
        }
      }
    }
    flush();
  }
  return lines;
}

function ellipsizeLine(
  line: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string {
  const ellipsis = '…';
  let chars = Array.from(line);
  while (chars.length > 0 && measure(font, `${chars.join('')}${ellipsis}`, fontSize) > maxWidth) {
    chars = chars.slice(0, -1);
  }
  return `${chars.join('').trimEnd()}${ellipsis}`;
}

export interface FittedText {
  fontSize: number;
  lines: string[];
  lineHeight: number;
  padding: number;
  truncated: boolean;
}

/** 与 fitTextToBox 使用同一套内边距，供导出器（如目录行）预先计算可用宽度。 */
export function textPadding(height: number): number {
  return Math.min(1.5, Math.max(0.35, height * 0.04));
}

/**
 * 目录行：只翻译标题，导出时按原字体字号重建“标题 + 点线 + 页码”，
 * 避免目录条目被合并成段落、也避免模型改写点线/页码。
 */
export function composeTocLine(
  title: string,
  pageLabel: string,
  font: PDFFont,
  characterSet: ReadonlySet<number>,
  maxWidth: number,
  originalFontSize: number,
): string {
  const titleText = sanitizeForFont(title, characterSet).replace(/\s+/g, ' ').trim();
  const labelText = sanitizeForFont(pageLabel, characterSet).replace(/\s+/g, ' ').trim();
  if (!labelText) return titleText;
  const startSize = Math.min(24, Math.max(6, originalFontSize));
  const minSize = Math.max(5, startSize - 4);
  for (let size = startSize; size >= minSize; size -= 0.5) {
    const spaceWidth = measure(font, ' ', size);
    const dotWidth = Math.max(0.5, measure(font, '.', size));
    const baseWidth = measure(font, titleText, size) + measure(font, labelText, size);
    if (baseWidth > maxWidth) continue;
    const available = maxWidth - baseWidth - spaceWidth * 2;
    const dotCount = Math.floor(available / dotWidth) - 1;
    if (dotCount >= 3) {
      return `${titleText} ${'.'.repeat(dotCount)} ${labelText}`;
    }
    if (baseWidth + spaceWidth <= maxWidth) return `${titleText} ${labelText}`;
  }
  return `${titleText} ${labelText}`;
}

/**
 * 在段落 Bounding Box 内自动缩放字号与折行，尽量完整显示译文且不溢出邻栏。
 * 最小字号 4pt；极端超长译文才会截断并追加省略号。
 */
export function fitTextToBox(
  text: string,
  font: PDFFont,
  characterSet: ReadonlySet<number>,
  width: number,
  height: number,
  originalFontSize: number,
): FittedText {
  const sanitized = sanitizeForFont(text, characterSet);
  const padding = textPadding(height);
  const maxWidth = Math.max(4, width - padding * 2);
  const maxHeight = Math.max(4, height - padding * 2);
  const startSize = Math.min(24, Math.max(6, originalFontSize));
  const minSize = 4;

  for (let size = startSize; size >= minSize; size -= 0.5) {
    const lineHeight = size * 1.22;
    const lines = wrapText(sanitized, font, size, maxWidth);
    if (lines.length === 0) {
      return { fontSize: size, lines: [], lineHeight, padding, truncated: false };
    }
    // 最后一行只需字形高度，不需要再算一份完整行距；避免单行标题/标签被不必要地缩小。
    const neededHeight = (lines.length - 1) * lineHeight + size;
    const fitsHeight = neededHeight <= maxHeight + 0.35;
    if (fitsHeight) {
      return { fontSize: size, lines, lineHeight, padding, truncated: false };
    }
  }

  const lineHeight = minSize * 1.22;
  const maxLines = Math.max(1, Math.floor((maxHeight - minSize) / lineHeight) + 1);
  const allLines = wrapText(sanitized, font, minSize, maxWidth);
  if (allLines.length <= maxLines) {
    return {
      fontSize: minSize,
      lines: allLines,
      lineHeight,
      padding,
      truncated: false,
    };
  }
  const kept = allLines.slice(0, maxLines);
  const lastIndex = kept.length - 1;
  if (lastIndex >= 0) {
    kept[lastIndex] = ellipsizeLine(kept[lastIndex] ?? '', font, minSize, maxWidth);
  }
  return { fontSize: minSize, lines: kept, lineHeight, padding, truncated: true };
}
