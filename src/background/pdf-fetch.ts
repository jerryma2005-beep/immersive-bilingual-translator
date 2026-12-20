import { AppError } from '@/src/utils/errors';
import { isRecord } from '@/src/types/messages';

const MAX_PDF_BYTES = 50 * 1024 * 1024;
const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

function invalid(message: string): never {
  throw new AppError('INVALID_PAYLOAD', message);
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function fileNameFromUrl(url: URL): string {
  const segment = url.pathname.split('/').filter(Boolean).at(-1);
  if (!segment) return 'document.pdf';
  try {
    const decoded = decodeURIComponent(segment);
    return decoded.toLowerCase().endsWith('.pdf') ? decoded : `${decoded}.pdf`;
  } catch {
    return 'document.pdf';
  }
}

function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
  if (utf8) {
    try {
      return decodeURIComponent(utf8.replace(/^"|"$/g, ''));
    } catch {
      // fallback to plain filename
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header)?.[1];
  return plain?.trim() || null;
}

function assertPdfMagic(bytes: Uint8Array): void {
  if (bytes.length < PDF_MAGIC.length) invalid('下载内容为空或不是 PDF 文件');
  for (let index = 0; index < PDF_MAGIC.length; index += 1) {
    if (bytes[index] !== PDF_MAGIC[index]) invalid('该 URL 返回的内容不是 PDF 文件');
  }
}

/**
 * Background 专用：按 URL 下载在线 PDF 并通过 base64 返回给扩展页面。
 * 仅允许 http/https、限制大小与超时、拒绝凭据 URL，并校验 PDF 魔数，避免成为任意 URL 代理。
 */
export async function fetchRemotePdf(payload: unknown): Promise<{
  base64: string;
  fileName: string;
  size: number;
  contentType: string;
}> {
  if (!isRecord(payload) || typeof payload.url !== 'string') invalid('pdf/fetch 需要 url 字符串');
  if (payload.url.length > 4096) invalid('PDF URL 过长');
  let url: URL;
  try {
    url = new URL(payload.url);
  } catch {
    invalid('PDF URL 格式不正确');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    invalid('仅支持加载 http/https 的在线 PDF');
  }
  if (url.username || url.password) invalid('PDF URL 不能包含账号密码');

  let response: Response;
  try {
    response = await fetch(url.href, {
      headers: { Accept: 'application/pdf,application/octet-stream;q=0.9' },
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '网络错误';
    throw new AppError('UNKNOWN', `加载在线 PDF 失败：${reason}`);
  }
  if (!response.ok) {
    throw new AppError('UNKNOWN', `加载在线 PDF 失败：HTTP ${response.status}`);
  }
  const contentType = response.headers.get('content-type') ?? 'application/octet-stream';
  if (/text\/html/i.test(contentType)) invalid('该 URL 返回的是网页而不是 PDF 文件');
  const declaredSize = Number(response.headers.get('content-length') ?? '0');
  if (Number.isFinite(declaredSize) && declaredSize > MAX_PDF_BYTES) {
    invalid('PDF 文件超过 50 MB 大小限制');
  }

  const reader = response.body?.getReader();
  if (!reader) invalid('无法读取 PDF 响应内容');
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > MAX_PDF_BYTES) {
          await reader.cancel();
          invalid('PDF 文件超过 50 MB 大小限制');
        }
        chunks.push(value);
      }
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    const reason = error instanceof Error ? error.message : '读取中断';
    throw new AppError('UNKNOWN', `加载在线 PDF 失败：${reason}`);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  assertPdfMagic(bytes);
  const dispositionName = fileNameFromDisposition(response.headers.get('content-disposition'));
  return {
    base64: bytesToBase64(bytes),
    fileName: dispositionName ?? fileNameFromUrl(url),
    size: bytes.byteLength,
    contentType,
  };
}
