import { parseTimedtextQuery } from './timedtext';

function resolveUrl(url: string): URL | null {
  try {
    return new URL(url, window.location.href);
  } catch {
    return null;
  }
}

function isInterestedUrl(url: string): boolean {
  const parsed = resolveUrl(url);
  if (!parsed) return false;
  if (parseTimedtextQuery(parsed.href)) return true;
  return parsed.pathname.endsWith('/youtubei/v1/player');
}

/**
 * MAIN world 网络旁路拦截：不发起任何请求，只读取页面自身 fetch/XHR 的响应副本。
 * 这样能拿到带 PO Token/POT 参数的 timedtext 内容；隔离世界再通过 postMessage 接收。
 * 任何旁路读取失败都不影响宿主页面原始请求。
 */
export function installYouTubeNetworkHooks(
  onCaptured: (url: string, text: string) => void,
): void {
  const originalFetch = window.fetch.bind(window);
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const requestUrl =
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const promise = originalFetch(input, init);
    if (isInterestedUrl(requestUrl)) {
      void promise
        .then(async (response) => {
          try {
            const text = await response.clone().text();
            onCaptured(requestUrl, text);
          } catch {
            // 页面原始响应已经返回；仅旁路克隆失败，忽略这次捕获。
          }
        })
        .catch(() => undefined);
    }
    return promise;
  }) as typeof window.fetch;

  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (
    this: XMLHttpRequest,
    ...args: Parameters<typeof originalOpen>
  ): void {
    const rawUrl = args[1];
    const urlText =
      typeof rawUrl === 'string' ? rawUrl : rawUrl instanceof URL ? rawUrl.href : String(rawUrl);
    if (isInterestedUrl(urlText)) {
      this.addEventListener(
        'load',
        () => {
          try {
            if (this.responseType === '' || this.responseType === 'text') {
              onCaptured(urlText, this.responseText);
            }
          } catch {
            // 非文本响应或已释放的 XHR：不参与字幕捕获。
          }
        },
        { once: true },
      );
    }
    originalOpen.apply(this, args);
  } as typeof originalOpen;
}
