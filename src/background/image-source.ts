import type { ImageTranslateResult } from '@/src/types/image';
import { AppError } from '@/src/utils/errors';

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SUPPORTED_IMAGE_MIME = /^image\/(png|jpeg|jpg|webp|gif|bmp)$/i;

export interface LoadedImage {
  bytes: Uint8Array;
  mimeType: string;
  base64: string;
  dataUrl: string;
  width: number;
  height: number;
}

function fail(message: string): never {
  throw new AppError('IMAGE_FAILED', message);
}

export function normalizeImageMime(mime: string): string | null {
  const lower = mime.trim().toLowerCase();
  if (!SUPPORTED_IMAGE_MIME.test(lower)) return null;
  return lower === 'image/jpg' ? 'image/jpeg' : lower;
}

/** 通过文件头识别栅格图片格式，避免把 HTML/脚本当作图片。 */
export function sniffImageMime(bytes: Uint8Array, _contentType: string): string | null {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return 'image/png';
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) {
    return 'image/gif';
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return 'image/webp';
  }
  if (bytes.length >= 2 && bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';
  return null;
}

export function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  let binary: string;
  try {
    binary = atob(clean);
  } catch {
    fail('图片 Base64 数据格式不正确');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function decodeDataUrl(dataUrl: string): { bytes: Uint8Array; mimeType: string } {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i.exec(dataUrl);
  if (!match) fail('imageDataUrl 必须是 image/*;base64 data URL');
  const mimeType = normalizeImageMime(match[1] ?? '');
  if (!mimeType) fail('仅支持 PNG / JPEG / WebP / GIF / BMP 图片');
  const bytes = base64ToBytes(match[2] ?? '');
  if (bytes.length === 0) fail('图片内容为空');
  if (bytes.length > MAX_IMAGE_BYTES) fail('图片超过 10 MB 大小限制');
  const sniffed = sniffImageMime(bytes, mimeType);
  if (!sniffed) fail('图片数据与声明的格式不一致');
  return { bytes, mimeType: sniffed };
}

async function measureImage(bytes: Uint8Array, mimeType: string): Promise<{ width: number; height: number }> {
  try {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const bitmap = await createImageBitmap(new Blob([copy.buffer], { type: mimeType }));
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    if (dimensions.width < 1 || dimensions.height < 1) fail('无法读取图片尺寸');
    return dimensions;
  } catch (error) {
    if (error instanceof AppError) throw error;
    fail('无法解码该图片，请确认格式为 PNG / JPEG / WebP / GIF / BMP');
  }
}

function parseHttpImageUrl(raw: string): URL {
  if (raw.length > 4096) fail('图片 URL 过长');
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    fail('图片 URL 格式不正确');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    fail('仅支持 http/https 图片 URL');
  }
  if (url.username || url.password) fail('图片 URL 不能包含账号密码');
  return url;
}

async function fetchImageBytes(
  url: URL,
  referer: string | undefined,
  signal: AbortSignal,
): Promise<{ bytes: Uint8Array; contentType: string }> {
  const headers: Record<string, string> = {
    Accept: 'image/avif,image/webp,image/apng,image/png,image/jpeg,image/gif,image/bmp,image/*;q=0.8',
  };
  const init: RequestInit = {
    method: 'GET',
    credentials: 'include',
    redirect: 'follow',
    signal,
    headers,
  };
  if (referer && /^https?:\/\//i.test(referer)) {
    // 部分站点按 Referer 做防盗链；同时设置 referrer 标准选项（Chrome 会在请求中携带）。
    headers.Referer = referer;
    init.referrer = referer;
  }
  let response: Response;
  try {
    response = await fetch(url.href, init);
  } catch (error) {
    if (signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    // 某些环境下禁止设置 referrer 选项时回退为不带 referrer 的普通请求。
    const plainInit: RequestInit = { ...init, headers: { Accept: headers.Accept ?? '*' }, referrer: 'about:client' };
    try {
      response = await fetch(url.href, plainInit);
    } catch (retryError) {
      const reason = retryError instanceof Error ? retryError.message : '网络错误';
      fail(`加载图片失败：${reason}`);
    }
  }
  if (!response.ok) fail(`加载图片失败：HTTP ${response.status}`);
  const contentType = response.headers.get('content-type') ?? '';
  if (/text\/html/i.test(contentType)) fail('该地址返回的是网页而不是图片');
  const declaredSize = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_BYTES) fail('图片超过 10 MB 大小限制');
  const reader = response.body?.getReader();
  if (!reader) fail('无法读取图片响应内容');
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > MAX_IMAGE_BYTES) {
        await reader.cancel();
        fail('图片超过 10 MB 大小限制');
      }
      chunks.push(value);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    fail('读取图片响应中断');
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { bytes, contentType };
}

/**
 * Background 专用图片取件：http/https 远程图片或 Content 提供的 data URL。
 * 返回无 CORS 污染的 data URL、像素尺寸与字节；限制 10 MB、20 秒超时、仅栅格图片格式。
 */
export async function loadImageSource(
  payload: { imageUrl?: string; imageDataUrl?: string },
  referer: string | undefined,
  signal: AbortSignal,
): Promise<LoadedImage> {
  const hasUrl = typeof payload.imageUrl === 'string' && payload.imageUrl.length > 0;
  const hasData = typeof payload.imageDataUrl === 'string' && payload.imageDataUrl.length > 0;
  if (hasUrl === hasData) fail('image/translate 需要且只能提供 imageUrl 或 imageDataUrl 之一');
  let bytes: Uint8Array;
  let mimeType: string;
  if (hasData) {
    const decoded = decodeDataUrl(payload.imageDataUrl ?? '');
    bytes = decoded.bytes;
    mimeType = decoded.mimeType;
  } else {
    const url = parseHttpImageUrl(payload.imageUrl ?? '');
    if (signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    const abort = (): void => controller.abort();
    signal.addEventListener('abort', abort, { once: true });
    try {
      const fetched = await fetchImageBytes(url, referer, controller.signal);
      bytes = fetched.bytes;
      const sniffed = sniffImageMime(bytes, fetched.contentType);
      if (!sniffed) fail('该地址返回的不是受支持的图片格式（PNG/JPEG/WebP/GIF/BMP）');
      mimeType = sniffed;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
    }
  }
  const { width, height } = await measureImage(bytes, mimeType);
  const base64 = bytesToBase64(bytes);
  return { bytes, mimeType, base64, dataUrl: `data:${mimeType};base64,${base64}`, width, height };
}

export type ImagePipelineResult = ImageTranslateResult;
export { fail as failImage };
