import { inferDirection, normalizeBbox, normalizeImageText, normalizeHexColor } from '@/src/core/image/geometry';
import { isRecord } from '@/src/types/messages';
import type { ImageTextBlock, OcrLanguage } from '@/src/types/image';
import { AppError, getErrorMessage } from '@/src/utils/errors';

export interface LocalOcrRequest {
  serviceUrl: string;
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  languages: OcrLanguage[];
  mangaMode: boolean;
  signal: AbortSignal;
}

function pixelArrayToBbox(
  raw: unknown,
  width: number,
  height: number,
): [number, number, number, number] | null {
  const normalized = normalizeBbox(raw);
  if (normalized) return normalized;
  if (!isRecord(raw)) return null;
  const numbers = [raw.x0, raw.y0, raw.x1, raw.y1].map((value) => Number(value));
  if (!numbers.every(Number.isFinite) || width <= 0 || height <= 0) return null;
  const [x0, y0, x1, y1] = numbers as [number, number, number, number];
  return normalizeBbox([y0 / height, x0 / width, y1 / height, x1 / width]);
}

/**
 * 本地 HTTP OCR 后端适配器（管线 B 的可插拔来源之一）。
 * 约定：POST {localOcrUrl}/ocr，JSON body `{ image: base64, mimeType, width, height, languages, manga }`；
 * 响应 `{ width?, height?, blocks: [{ bbox: [ymin,xmin,ymax,xmax] 或 {x0,y0,x1,y1}, text, direction?, confidence? }] }`。
 * 具体后端（PaddleOCR / manga-image-translator 适配器）只需遵循该 JSON 协议；网络请求只在 Background 发起。
 */
export async function callLocalOcr(request: LocalOcrRequest): Promise<{
  width: number;
  height: number;
  blocks: ImageTextBlock[];
}> {
  let baseUrl: URL;
  try {
    baseUrl = new URL(request.serviceUrl);
  } catch {
    throw new AppError('IMAGE_FAILED', '本地 OCR 服务地址格式不正确');
  }
  if (baseUrl.protocol !== 'http:' && baseUrl.protocol !== 'https:') {
    throw new AppError('IMAGE_FAILED', '本地 OCR 服务地址必须以 http(s):// 开头');
  }
  const endpoint = `${request.serviceUrl.replace(/\/+$/, '')}/ocr`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60_000);
  const abort = (): void => controller.abort();
  request.signal.addEventListener('abort', abort, { once: true });
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        image: request.base64,
        mimeType: request.mimeType,
        width: request.width,
        height: request.height,
        languages: request.languages,
        manga: request.mangaMode,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (request.signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    const reason = getErrorMessage(error);
    throw new AppError(
      'IMAGE_FAILED',
      /abort|timeout/i.test(reason)
        ? '本地 OCR 服务请求超时（60 秒）'
        : `无法连接本地 OCR 服务（${endpoint}）：${reason}`,
    );
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener('abort', abort);
  }
  if (!response.ok) {
    throw new AppError('IMAGE_FAILED', `本地 OCR 服务返回 HTTP ${response.status}`);
  }
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new AppError('IMAGE_FAILED', '本地 OCR 服务返回的不是 JSON');
  }
  if (!isRecord(data) || !Array.isArray(data.blocks)) {
    throw new AppError('IMAGE_FAILED', '本地 OCR 响应缺少 blocks 数组');
  }
  const width = typeof data.width === 'number' && data.width > 0 ? data.width : request.width;
  const height = typeof data.height === 'number' && data.height > 0 ? data.height : request.height;
  const blocks: ImageTextBlock[] = [];
  for (const item of data.blocks) {
    if (blocks.length >= 120) break;
    if (!isRecord(item) || typeof item.text !== 'string') continue;
    const text = normalizeImageText(item.text);
    if (!text) continue;
    const bbox = pixelArrayToBbox(item.bbox, width, height);
    if (!bbox) continue;
    const direction =
      item.direction === 'vertical' || item.direction === 'horizontal'
        ? item.direction
        : inferDirection(bbox, text, height / width);
    blocks.push({
      bbox,
      original_text: text,
      translated_text: '',
      direction,
      bg_color: normalizeHexColor(item.bg_color),
      text_color: normalizeHexColor(item.text_color),
    });
  }
  return { width: Math.round(width), height: Math.round(height), blocks };
}
