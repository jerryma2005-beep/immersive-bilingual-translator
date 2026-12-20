import type { PdfRect } from '@/src/types/pdf';
import type { RawPdfLine } from './extract-lines';

const CJK_CHAR = /[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef]/;

export function joinLineTexts(lines: RawPdfLine[]): string {
  let result = '';
  for (const line of lines) {
    const text = line.text.trim();
    if (!text) continue;
    if (!result) {
      result = text;
      continue;
    }
    const last = result.slice(-1);
    const first = text.slice(0, 1);
    if (/[A-Za-z]-$/.test(result) && /^[a-z]/.test(text)) {
      // 英文断词换行：去掉行尾连字符再拼接。
      result = `${result.slice(0, -1)}${text}`;
    } else if (CJK_CHAR.test(last) || CJK_CHAR.test(first)) {
      result += text;
    } else {
      result += ` ${text}`;
    }
  }
  return result;
}

export function rectOfLines(lines: RawPdfLine[]): PdfRect {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const line of lines) {
    x0 = Math.min(x0, line.x);
    y0 = Math.min(y0, line.y);
    x1 = Math.max(x1, line.x + line.width);
    y1 = Math.max(y1, line.y + line.height);
  }
  return {
    x: x0 === Infinity ? 0 : x0,
    y: y0 === Infinity ? 0 : y0,
    width: x1 === -Infinity ? 0 : Math.max(1, x1 - x0),
    height: y1 === -Infinity ? 0 : Math.max(1, y1 - y0),
  };
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? (sorted[middle] ?? 0)
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction));
  return sorted[index] ?? 0;
}

/** 以字符数为权重的中位字号：抗标题/脚注等少量大字号/小字号干扰。 */
export function bodyFontSizeOf(lines: RawPdfLine[]): number {
  const body = lines.filter((line) => line.text.trim());
  if (body.length === 0) return 10;
  const sorted = [...body].sort((a, b) => a.fontSize - b.fontSize);
  const total = body.reduce((sum, line) => sum + Math.max(1, line.text.length), 0);
  let cumulative = 0;
  for (const line of sorted) {
    cumulative += Math.max(1, line.text.length);
    if (cumulative >= total / 2) return line.fontSize;
  }
  return sorted[sorted.length - 1]?.fontSize ?? 10;
}
