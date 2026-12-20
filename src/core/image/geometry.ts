import type { ImageBbox, ImageTextDirection } from '@/src/types/image';

export const CSS_TEXT_FONT = '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif';

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/**
 * 校验并归一化 Vision / 接口给出的 bbox：[ymin, xmin, ymax, xmax]。
 * 接受 0–1 归一化坐标，也兼容 0–100 的百分比坐标；像素坐标或非法值返回 null。
 */
export function normalizeBbox(value: unknown): ImageBbox | null {
  if (!Array.isArray(value) || value.length !== 4) return null;
  const numbers: number[] = [];
  for (const item of value) {
    if (typeof item !== 'number' || !Number.isFinite(item)) return null;
    numbers.push(item);
  }
  let [ymin, xmin, ymax, xmax] = numbers as [number, number, number, number];
  const maxAbs = Math.max(Math.abs(ymin), Math.abs(xmin), Math.abs(ymax), Math.abs(xmax));
  if (maxAbs > 1.0001) {
    if (maxAbs <= 100.0001) {
      ymin /= 100;
      xmin /= 100;
      ymax /= 100;
      xmax /= 100;
    } else {
      return null;
    }
  }
  if (ymax < ymin) [ymin, ymax] = [ymax, ymin];
  if (xmax < xmin) [xmin, xmax] = [xmax, xmin];
  ymin = clamp01(ymin);
  xmin = clamp01(xmin);
  ymax = clamp01(ymax);
  xmax = clamp01(xmax);
  if (ymax - ymin < 0.001 || xmax - xmin < 0.001) return null;
  return [ymin, xmin, ymax, xmax];
}

export function normalizeImageText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

const CJK_RE = /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\uf900-\ufaff]/;

export function containsCjk(text: string): boolean {
  return CJK_RE.test(text);
}

/** 依据实际像素宽高比推断竖排：仅当 bbox 明显竖长且文本包含 CJK 时判为竖排。 */
export function inferDirection(
  bbox: ImageBbox,
  text: string,
  imageHeightOverWidth = 1,
): ImageTextDirection {
  const [ymin, xmin, ymax, xmax] = bbox;
  const pixelRatio = ((ymax - ymin) / (xmax - xmin)) * imageHeightOverWidth;
  return pixelRatio > 1.35 && containsCjk(text) ? 'vertical' : 'horizontal';
}

export function normalizeHexColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let hex = value.trim().toLowerCase();
  if (/^#[0-9a-f]{3}$/.test(hex)) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return /^#[0-9a-f]{6}$/.test(hex) ? hex : null;
}

export function hexToRgb(hex: string): [number, number, number] | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

/** sRGB 相对亮度；用于在白底/深色背景上自动选择对比文字颜色。 */
export function relativeLuminance(rgb: readonly [number, number, number]): number {
  const channels = rgb.map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

export function pickContrastColors(bg: readonly [number, number, number]): {
  text: string;
  stroke: string;
} {
  return relativeLuminance(bg) > 0.5
    ? { text: '#111111', stroke: '#ffffff' }
    : { text: '#ffffff', stroke: '#111111' };
}

export function rgbToCss(rgb: readonly [number, number, number]): string {
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

/**
 * 边缘采样主背景色：按 4bit 量化分桶取出现次数最多的颜色桶均值；
 * 若没有明显主色（覆盖率 < 45%，如渐变/照片背景）则退回全部样本均值。
 */
export function chooseDominantColor(
  samples: readonly (readonly [number, number, number, number])[],
): [number, number, number] {
  const visible = samples.filter((sample) => (sample[3] ?? 255) > 32);
  if (visible.length === 0) return [255, 255, 255];
  interface Bucket { count: number; r: number; g: number; b: number; }
  const buckets = new Map<string, Bucket>();
  let totalR = 0;
  let totalG = 0;
  let totalB = 0;
  for (const sample of visible) {
    const r = Math.min(255, Math.max(0, sample[0]));
    const g = Math.min(255, Math.max(0, sample[1]));
    const b = Math.min(255, Math.max(0, sample[2]));
    totalR += r;
    totalG += g;
    totalB += b;
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }
  let best: Bucket | null = null;
  for (const bucket of buckets.values()) {
    if (!best || bucket.count > best.count) best = bucket;
  }
  if (best && best.count / visible.length >= 0.45 && best.count > 0) {
    return [best.r / best.count, best.g / best.count, best.b / best.count];
  }
  return [totalR / visible.length, totalG / visible.length, totalB / visible.length];
}
