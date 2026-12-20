import type { ImageTextBlock, OcrPixelBlock } from '@/src/types/image';
import { containsCjk, normalizeImageText } from './geometry';

export interface OcrBboxLike {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface OcrLineLike {
  text?: string;
  bbox?: OcrBboxLike;
  confidence?: number;
}

export interface OcrParagraphLike {
  text?: string;
  bbox?: OcrBboxLike;
  confidence?: number;
  lines?: readonly OcrLineLike[];
}

export interface OcrBlockLike {
  paragraphs?: readonly OcrParagraphLike[];
}

/** 兼容 Tesseract.js Page 的结构化子集（只依赖必要字段，便于纯函数测试）。 */
export interface OcrPageLike {
  blocks?: readonly OcrBlockLike[] | null;
  lines?: readonly OcrLineLike[];
}

function validBox(bbox: OcrBboxLike | undefined): bbox is OcrBboxLike {
  return Boolean(
    bbox &&
      [bbox.x0, bbox.y0, bbox.x1, bbox.y1].every((value) => Number.isFinite(value)) &&
      bbox.x1 - bbox.x0 >= 2 &&
      bbox.y1 - bbox.y0 >= 2,
  );
}

function unionBoxes(lines: readonly OcrLineLike[]): OcrBboxLike | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const line of lines) {
    if (!validBox(line.bbox)) continue;
    x0 = Math.min(x0, line.bbox.x0);
    y0 = Math.min(y0, line.bbox.y0);
    x1 = Math.max(x1, line.bbox.x1);
    y1 = Math.max(y1, line.bbox.y1);
  }
  return Number.isFinite(x0) && x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
}

/** 多行 OCR 文本：拉丁行之间补空格，CJK 行直接拼接。 */
export function joinOcrParagraphText(raw: string): string {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  let joined = '';
  for (const line of lines) {
    if (!joined) {
      joined = line;
    } else if (containsCjk(joined.slice(-1)) || containsCjk(line.slice(0, 1))) {
      joined += line;
    } else {
      joined += ` ${line}`;
    }
  }
  return normalizeImageText(joined);
}

function average(values: readonly number[]): number {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

/**
 * 从 Tesseract 的 blocks → paragraphs 结构提取文字块：
 * 同一段落（通常对应一个对话气泡/一段旁白）合并成一块；低置信度噪声过滤；竖排依据像素宽高比与 CJK 判断。
 */
export function extractOcrPixelBlocks(
  page: OcrPageLike,
  minConfidence = 30,
): OcrPixelBlock[] {
  const result: OcrPixelBlock[] = [];
  const push = (paragraph: OcrParagraphLike): void => {
    const lines = paragraph.lines ?? [];
    const text = paragraph.text
      ? joinOcrParagraphText(paragraph.text)
      : joinOcrParagraphText(lines.map((line) => line.text ?? '').join('\n'));
    if (!text) return;
    const bbox = validBox(paragraph.bbox) ? paragraph.bbox : unionBoxes(lines);
    if (!bbox) return;
    const lineConfidences = lines
      .map((line) => line.confidence)
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const confidence =
      typeof paragraph.confidence === 'number' && Number.isFinite(paragraph.confidence)
        ? paragraph.confidence
        : average(lineConfidences);
    if (confidence > 0 && confidence < minConfidence) return;
    const width = bbox.x1 - bbox.x0;
    const height = bbox.y1 - bbox.y0;
    result.push({
      x0: Math.round(bbox.x0),
      y0: Math.round(bbox.y0),
      x1: Math.round(bbox.x1),
      y1: Math.round(bbox.y1),
      text,
      confidence: Math.round(confidence),
      direction: height > width * 1.35 && containsCjk(text) ? 'vertical' : 'horizontal',
    });
  };

  for (const block of page.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      push(paragraph);
      if (result.length >= 120) return result;
    }
  }
  if (result.length === 0) {
    for (const line of page.lines ?? []) {
      push({ text: line.text, bbox: line.bbox, confidence: line.confidence, lines: [line] });
      if (result.length >= 120) break;
    }
  }
  return result;
}

/** 像素坐标 → 归一化 bbox；译文留空，由后续三引擎翻译填充。 */
export function pixelBlocksToNormalized(
  pixels: readonly OcrPixelBlock[],
  width: number,
  height: number,
): ImageTextBlock[] {
  if (!(width > 0) || !(height > 0)) return [];
  const blocks: ImageTextBlock[] = [];
  for (const block of pixels) {
    const x0 = Math.max(0, Math.min(width, block.x0));
    const y0 = Math.max(0, Math.min(height, block.y0));
    const x1 = Math.max(0, Math.min(width, block.x1));
    const y1 = Math.max(0, Math.min(height, block.y1));
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    blocks.push({
      bbox: [y0 / height, x0 / width, y1 / height, x1 / width],
      original_text: block.text,
      translated_text: '',
      direction: block.direction ?? 'horizontal',
      bg_color: null,
      text_color: null,
    });
  }
  return blocks;
}
