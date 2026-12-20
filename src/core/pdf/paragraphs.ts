import type { PdfDocumentModel, PdfPageModel, PdfParagraph } from '@/src/types/pdf';
import type { RawPdfLine, RawPdfPage } from './extract-lines';
import { classifyLines, type LockedLines } from './line-rules';
import {
  bodyFontSizeOf,
  joinLineTexts,
  median,
  percentile,
  rectOfLines,
} from './paragraph-geometry';

const BULLET_PATTERN =
  /^\s*(?:[•●▪◦‣·*-]|\d{1,3}[.)]|[a-zA-Z][.)])\s+/;
const SENTENCE_END = /[.!?。！？]$/;
const SPANNING_WIDTH_RATIO = 0.62;
const TOC_LINE_PATTERN = /^(.*?\S)\s*([.·…]{4,})\s*(\d{1,4}|[ivxlcdm]{1,6})\s*$/i;

export function isBulletLine(text: string): boolean {
  return BULLET_PATTERN.test(text);
}

/** 解析目录行：标题 + 长点线 + 页码；只翻译标题，导出时重建点线与页码。 */
export function parseTocLine(text: string): { title: string; pageLabel: string } | null {
  const match = TOC_LINE_PATTERN.exec(text.trim());
  if (!match) return null;
  const title = match[1]?.trim() ?? '';
  const pageLabel = match[3]?.trim() ?? '';
  return title && pageLabel ? { title, pageLabel } : null;
}

function isHeadingLine(line: RawPdfLine, bodyFontSize: number): boolean {
  return (
    line.fontSize >= bodyFontSize * 1.22 ||
    (line.bold && line.fontSize >= bodyFontSize * 1.04)
  );
}

/** 扫描页面中部、没有任何行跨越的竖向空白带，用于识别左右分栏。 */
export function detectColumnGutter(lines: RawPdfLine[], pageWidth: number): number | null {
  if (lines.length < 4 || pageWidth <= 0) return null;
  const candidates: number[] = [];
  const step = Math.max(2, pageWidth * 0.004);
  for (let gutter = pageWidth * 0.25; gutter <= pageWidth * 0.75; gutter += step) {
    let crossing = false;
    let left = 0;
    let right = 0;
    for (const line of lines) {
      if (line.width > pageWidth * SPANNING_WIDTH_RATIO) continue;
      if (line.x < gutter - 1 && line.x + line.width > gutter + 1) {
        crossing = true;
        break;
      }
      if (line.x + line.width <= gutter + 1) left += 1;
      else if (line.x >= gutter - 1) right += 1;
    }
    if (!crossing && left >= 2 && right >= 2) candidates.push(gutter);
  }
  return candidates.length > 0 ? median(candidates) : null;
}

function columnOf(line: RawPdfLine, gutter: number | null, pageWidth: number): number {
  if (gutter === null) return 0;
  if (line.width > pageWidth * SPANNING_WIDTH_RATIO) return -1;
  if (line.x + line.width <= gutter + 1) return 0;
  if (line.x >= gutter - 1) return 1;
  return -1; // 跨越栏间空白带的标题/摘要等整行内容
}

interface ParagraphBuildContext {
  page: RawPdfPage;
  bodyFontSize: number;
  columnIndex: number;
  seq: { value: number };
}

function makeParagraph(lines: RawPdfLine[], context: ParagraphBuildContext): PdfParagraph {
  const first = lines[0];
  const kind = first && isHeadingLine(first, context.bodyFontSize)
    ? 'heading'
    : first && isBulletLine(first.text)
      ? 'list'
      : 'paragraph';
  return {
    id: `p-${context.page.index + 1}-${context.seq.value++}`,
    pageIndex: context.page.index,
    kind,
    text: joinLineTexts(lines),
    bbox: rectOfLines(lines),
    fontSize: bodyFontSizeOf(lines),
    lineCount: lines.length,
    columnIndex: context.columnIndex,
    locked: false,
  };
}

function makeFormulaParagraph(line: RawPdfLine, context: ParagraphBuildContext): PdfParagraph {
  return {
    id: `p-${context.page.index + 1}-${context.seq.value++}`,
    pageIndex: context.page.index,
    kind: 'formula',
    text: line.text,
    bbox: { x: line.x, y: line.y, width: line.width, height: line.height },
    fontSize: line.fontSize,
    lineCount: 1,
    columnIndex: context.columnIndex,
    locked: true,
    lockReason: 'formula',
  };
}

function makeTocParagraph(
  line: RawPdfLine,
  parts: { title: string; pageLabel: string },
  context: ParagraphBuildContext,
): PdfParagraph {
  return {
    id: `p-${context.page.index + 1}-${context.seq.value++}`,
    pageIndex: context.page.index,
    kind: 'toc',
    text: parts.title,
    bbox: { x: line.x, y: line.y, width: line.width, height: line.height },
    fontSize: line.fontSize,
    lineCount: 1,
    columnIndex: context.columnIndex,
    locked: false,
    tocPageLabel: parts.pageLabel,
  };
}

function shouldStartParagraph(
  prev: RawPdfLine,
  line: RawPdfLine,
  medianGap: number,
  columnLeft: number,
  columnWidth: number,
  bodyFontSize: number,
): boolean {
  const gap = line.baseline - prev.baseline;
  const gapBreak =
    gap > Math.max(medianGap * 1.55, Math.max(prev.fontSize, line.fontSize) * 1.65, 6);
  const indent = line.x - columnLeft;
  const prevIndent = prev.x - columnLeft;
  const indentBreak =
    indent > Math.max(line.fontSize * 0.75, 4) &&
    indent - prevIndent > line.fontSize * 0.4 &&
    !isBulletLine(prev.text);
  const fontBreak =
    Math.abs(line.fontSize - prev.fontSize) / Math.max(prev.fontSize, 1) > 0.16;
  const headingBreak =
    isHeadingLine(prev, bodyFontSize) !== isHeadingLine(line, bodyFontSize);
  const bulletBreak = isBulletLine(line.text);
  const sentenceBreak =
    SENTENCE_END.test(prev.text.trim()) &&
    prev.width < columnWidth * 0.8 &&
    gap > medianGap * 1.1;
  // 图示标注/表格单元格中，相邻行可能水平错开或彼此不重叠（不是同一段落）。
  const overlap =
    Math.min(prev.x + prev.width, line.x + line.width) - Math.max(prev.x, line.x);
  const noHorizontalOverlap = overlap <= 0;
  const shift = Math.abs(line.x - prev.x);
  const largeShift =
    shift > Math.max(prev.fontSize, line.fontSize) * 3 &&
    shift > Math.min(prev.width, line.width) * 0.5;
  return (
    gapBreak ||
    indentBreak ||
    fontBreak ||
    headingBreak ||
    bulletBreak ||
    sentenceBreak ||
    noHorizontalOverlap ||
    largeShift
  );
}

function buildPage(page: RawPdfPage, locked: LockedLines): PdfPageModel {
  const bodyLines = page.lines.filter((line) => {
    const reason = locked.get(line);
    return reason !== 'header-footer' && reason !== 'page-number';
  });
  const formulaLines = new Set(
    bodyLines.filter((line) => locked.get(line) === 'formula'),
  );
  const nonFormula = bodyLines.filter((line) => !formulaLines.has(line));
  const gutter = detectColumnGutter(nonFormula, page.width);
  const bodyFontSize = bodyFontSizeOf(nonFormula);

  const groups = new Map<number, RawPdfLine[]>();
  for (const line of bodyLines) {
    const column = columnOf(line, gutter, page.width);
    const group = groups.get(column) ?? [];
    group.push(line);
    groups.set(column, group);
  }

  const seq = { value: 0 };
  const paragraphs: PdfParagraph[] = [];
  const columns = [...groups.keys()].sort((a, b) => a - b);
  for (const columnIndex of columns) {
    const lines = (groups.get(columnIndex) ?? []).sort(
      (a, b) => a.baseline - b.baseline || a.x - b.x,
    );
    if (lines.length === 0) continue;
    const contentLines = lines.filter((line) => !formulaLines.has(line));
    const left = percentile(contentLines.map((line) => line.x), 0.1);
    const right = Math.max(0, ...contentLines.map((line) => line.x + line.width));
    const columnWidth = Math.max(1, right - left);
    const gaps: number[] = [];
    for (let index = 1; index < contentLines.length; index += 1) {
      const previous = contentLines[index - 1];
      const current = contentLines[index];
      if (!previous || !current) continue;
      const gap = current.baseline - previous.baseline;
      if (gap > 0) gaps.push(gap);
    }
    const medianGap = median(gaps) || bodyFontSize * 1.2;

    const context: ParagraphBuildContext = {
      page,
      bodyFontSize,
      columnIndex,
      seq,
    };
    let currentLines: RawPdfLine[] = [];
    const flush = (): void => {
      if (currentLines.length === 0) return;
      paragraphs.push(makeParagraph(currentLines, context));
      currentLines = [];
    };

    for (const line of lines) {
      if (formulaLines.has(line)) {
        flush();
        paragraphs.push(makeFormulaParagraph(line, context));
        continue;
      }
      const toc = parseTocLine(line.text);
      if (toc) {
        flush();
        paragraphs.push(makeTocParagraph(line, toc, context));
        continue;
      }
      const previous = currentLines[currentLines.length - 1];
      if (
        previous &&
        shouldStartParagraph(previous, line, medianGap, left, columnWidth, bodyFontSize)
      ) {
        flush();
      }
      currentLines.push(line);
    }
    flush();
  }

  return { index: page.index, width: page.width, height: page.height, paragraphs };
}

/** 把 PDF.js 提取的原始行合并为按阅读顺序排列的段落模型（纯函数）。 */
export function buildDocumentModel(pages: RawPdfPage[]): PdfDocumentModel {
  const locked = classifyLines(pages);
  const builtPages = pages.map((page) => buildPage(page, locked));
  return {
    pageCount: builtPages.length,
    pages: builtPages,
    paragraphs: builtPages.flatMap((page) => page.paragraphs),
  };
}
