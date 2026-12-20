import type { ImageTextBlock } from '@/src/types/image';
import {
  CSS_TEXT_FONT,
  chooseDominantColor,
  inferDirection,
  normalizeImageText,
  pickContrastColors,
  rgbToCss,
} from './geometry';
import { fitHorizontalText, fitVerticalText } from './text-layout';

const MAX_CANVAS_DIMENSION = 2600;

export interface DrawImageOptions {
  /** Options → 图片与漫画：强制横排（默认 false，按 bbox 与 direction 自动判断）。 */
  forceHorizontal: boolean;
}

interface PixelRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** 读取 bbox 四周内缘像素（并做 4bit 分桶）得到主背景色；用于擦除填充与对比文字颜色。 */
function sampleBackground(
  ctx: CanvasRenderingContext2D,
  rect: PixelRect,
  width: number,
  height: number,
): [number, number, number] {
  // 采样 bbox 内缘约 10%（最多 24px）的一圈：太贴边会采到气泡的黑色描边而误判背景色。
  const minSide = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0);
  const inset = Math.min(24, Math.max(3, minSide * 0.1));
  const left = Math.max(0, Math.floor(rect.x0 + inset));
  const top = Math.max(0, Math.floor(rect.y0 + inset));
  const right = Math.min(width - 1, Math.floor(rect.x1 - inset));
  const bottom = Math.min(height - 1, Math.floor(rect.y1 - inset));
  if (right < left || bottom < top) return [255, 255, 255];
  let image: ImageData;
  try {
    image = ctx.getImageData(left, top, right - left + 1, bottom - top + 1);
  } catch {
    return [255, 255, 255];
  }
  const samples: [number, number, number, number][] = [];
  const sampleAt = (x: number, y: number): void => {
    const px = clamp(Math.round(x) - left, 0, image.width - 1);
    const py = clamp(Math.round(y) - top, 0, image.height - 1);
    const index = (py * image.width + px) * 4;
    samples.push([
      image.data[index] ?? 0,
      image.data[index + 1] ?? 0,
      image.data[index + 2] ?? 0,
      image.data[index + 3] ?? 255,
    ]);
  };
  const steps = 10;
  for (let step = 0; step <= steps; step += 1) {
    const t = step / steps;
    const x = left + (right - left) * t;
    const y = top + (bottom - top) * t;
    sampleAt(x, top);
    sampleAt(x, bottom);
    sampleAt(left, y);
    sampleAt(right, y);
  }
  return chooseDominantColor(samples);
}

function drawHorizontalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  rect: PixelRect,
  colors: { text: string; stroke: string },
): void {
  const width = rect.x1 - rect.x0;
  const height = rect.y1 - rect.y0;
  const measure = (sample: string, fontSize: number): number => {
    ctx.font = `600 ${fontSize}px ${CSS_TEXT_FONT}`;
    return ctx.measureText(sample).width;
  };
  const layout = fitHorizontalText(text, width, height, measure);
  ctx.font = `600 ${layout.fontSize}px ${CSS_TEXT_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, layout.fontSize * 0.1);
  ctx.strokeStyle = colors.stroke;
  ctx.fillStyle = colors.text;
  const lineHeight = layout.fontSize * 1.18;
  const centerX = (rect.x0 + rect.x1) / 2;
  const startY = rect.y0 + (height - layout.lines.length * lineHeight) / 2 + lineHeight / 2;
  layout.lines.forEach((line, index) => {
    const y = startY + index * lineHeight;
    ctx.strokeText(line, centerX, y);
    ctx.fillText(line, centerX, y);
  });
}

function drawVerticalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  rect: PixelRect,
  colors: { text: string; stroke: string },
): void {
  const width = rect.x1 - rect.x0;
  const height = rect.y1 - rect.y0;
  const layout = fitVerticalText(text, width, height);
  ctx.font = `600 ${layout.fontSize}px ${CSS_TEXT_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1.5, layout.fontSize * 0.1);
  ctx.strokeStyle = colors.stroke;
  ctx.fillStyle = colors.text;
  const columnWidth = layout.fontSize * 1.08;
  const columnHeight = layout.fontSize * 1.04;
  const totalWidth = layout.columns.length * columnWidth;
  const startX = rect.x0 + (width + totalWidth) / 2 - columnWidth / 2;
  layout.columns.forEach((column, columnIndex) => {
    const x = startX - columnIndex * columnWidth;
    const startY = rect.y0 + (height - column.length * columnHeight) / 2 + columnHeight / 2;
    column.forEach((char, charIndex) => {
      const y = startY + charIndex * columnHeight;
      ctx.strokeText(char, x, y);
      ctx.fillText(char, x, y);
    });
  });
}

/**
 * 把原图绘制到离屏 canvas，逐块擦除原文并重排译文：
 * 边缘主色/均值擦除 → 对比色文字 + 描边 → 二分最大字号 → 横/竖排 → 居中绘制。
 * 原图不修改；调用方把生成的 canvas 作为覆盖层呈现即可。
 */
export function drawTranslatedImage(
  canvas: HTMLCanvasElement,
  image: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number,
  blocks: readonly ImageTextBlock[],
  options: DrawImageOptions,
): void {
  if (!(naturalWidth > 0) || !(naturalHeight > 0)) return;
  const scale = Math.min(1, MAX_CANVAS_DIMENSION / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));
  canvas.width = width;
  canvas.height = height;
  // 后续会按文字块多次 getImageData 采样背景色；声明 willReadFrequently 避免 Chrome 的 Canvas2D 回读警告。
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('无法获取 Canvas 2D 上下文');
  ctx.drawImage(image, 0, 0, width, height);
  const aspect = naturalHeight / naturalWidth;

  for (const block of blocks) {
    const text = normalizeImageText(block.translated_text || block.original_text);
    if (!text) continue;
    const [ymin, xmin, ymax, xmax] = block.bbox;
    const rect: PixelRect = {
      x0: xmin * width,
      y0: ymin * height,
      x1: xmax * width,
      y1: ymax * height,
    };
    const boxWidth = rect.x1 - rect.x0;
    const boxHeight = rect.y1 - rect.y0;
    if (boxWidth < 8 || boxHeight < 8) continue;
    const bg = sampleBackground(ctx, rect, width, height);
    const erasePad = clamp(Math.min(boxWidth, boxHeight) * 0.04, 2, 14);
    const eraseX0 = clamp(Math.floor(rect.x0 - erasePad), 0, width);
    const eraseY0 = clamp(Math.floor(rect.y0 - erasePad), 0, height);
    const eraseX1 = clamp(Math.ceil(rect.x1 + erasePad), 0, width);
    const eraseY1 = clamp(Math.ceil(rect.y1 + erasePad), 0, height);
    ctx.fillStyle = rgbToCss(bg);
    ctx.fillRect(eraseX0, eraseY0, eraseX1 - eraseX0, eraseY1 - eraseY0);

    const vertical =
      !options.forceHorizontal &&
      (block.direction === 'vertical' || inferDirection(block.bbox, text, aspect) === 'vertical');
    const colors = pickContrastColors(bg);
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.x0, rect.y0, boxWidth, boxHeight);
    ctx.clip();
    if (vertical) drawVerticalText(ctx, text, rect, colors);
    else drawHorizontalText(ctx, text, rect, colors);
    ctx.restore();
  }
}
