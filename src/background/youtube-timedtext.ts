import { AppError } from '@/src/utils/errors';
import { isRecord } from '@/src/types/messages';

const MAX_TIMEDTEXT_BYTES = 4 * 1024 * 1024;
const ALLOWED_HOSTS = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);

function invalid(message: string): never {
  throw new AppError('INVALID_PAYLOAD', message);
}

function validateTimedtextUrl(input: unknown): URL {
  if (!isRecord(input) || typeof input.url !== 'string') {
    invalid('youtube/timedtext 需要 url 字符串');
  }
  if (input.url.length > 4096) invalid('YouTube 字幕 URL 过长');
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    invalid('YouTube 字幕 URL 格式不正确');
  }
  if (url.protocol !== 'https:') invalid('仅允许 https 的 YouTube 字幕地址');
  if (url.username || url.password) invalid('YouTube 字幕 URL 不能包含账号密码');
  if (!ALLOWED_HOSTS.has(url.hostname.toLowerCase())) {
    invalid('仅允许 YouTube 官方域名的字幕地址');
  }
  if (url.pathname !== '/api/timedtext') {
    invalid('仅允许代理 YouTube /api/timedtext 字幕接口');
  }
  // 固定请求 json3 以便严格解析；fmt 不在 YouTube 签名参数内，可安全覆盖。
  url.searchParams.set('fmt', 'json3');
  return url;
}

async function readLimitedText(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > MAX_TIMEDTEXT_BYTES) {
      await reader.cancel();
      throw new AppError('YOUTUBE_FAILED', 'YouTube 字幕内容超过 4 MB 限制');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8').decode(bytes);
}

/**
 * Background 专用：按用途严格限定的 YouTube timedtext 代理。
 * 只接受 YouTube 官方域名的 https /api/timedtext，拒绝凭据 URL 与重定向；不做通用网络代理。
 * 某些地区/无 PO Token 环境下 YouTube 会返回 200 空响应，此时由前台页面内拦截路径兜底。
 */
export async function fetchYouTubeTimedtext(input: unknown): Promise<{
  text: string;
  contentType: string;
}> {
  const url = validateTimedtextUrl(input);
  let response: Response;
  try {
    response = await fetch(url.href, {
      method: 'GET',
      credentials: 'include',
      redirect: 'error',
      headers: { Accept: 'application/json,text/xml,text/plain,*/*;q=0.1' },
      signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '网络错误';
    throw new AppError('YOUTUBE_FAILED', `获取 YouTube 字幕失败：${reason}`);
  }
  if (!response.ok) {
    throw new AppError('YOUTUBE_FAILED', `获取 YouTube 字幕失败：HTTP ${response.status}`);
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (/text\/html/i.test(contentType)) return { text: '', contentType };
  try {
    const text = await readLimitedText(response);
    return { text, contentType };
  } catch (error) {
    if (error instanceof AppError) throw error;
    const reason = error instanceof Error ? error.message : '读取中断';
    throw new AppError('YOUTUBE_FAILED', `读取 YouTube 字幕失败：${reason}`);
  }
}
