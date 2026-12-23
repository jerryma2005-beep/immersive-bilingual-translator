import {
  TranslationRequestError,
  isAbortError,
  createAbortError,
} from './errors';

interface TimedSignal {
  signal: AbortSignal;
  didTimeout: () => boolean;
  cleanup: () => void;
}

function withTimeout(parent: AbortSignal | null | undefined, timeoutMs: number): TimedSignal {
  const controller = new AbortController();
  let timedOut = false;
  const onAbort = () => controller.abort();
  if (parent?.aborted) controller.abort();
  else parent?.addEventListener('abort', onAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      parent?.removeEventListener('abort', onAbort);
    },
  };
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : undefined;
}

function summarizeErrorBody(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  try {
    const parsed = JSON.parse(trimmed) as {
      error?: { message?: unknown } | string;
      message?: unknown;
    };
    if (typeof parsed.error === 'string') return parsed.error.slice(0, 200);
    if (typeof parsed.error?.message === 'string') return parsed.error.message.slice(0, 200);
    if (typeof parsed.message === 'string') return parsed.message.slice(0, 200);
  } catch {
    // 非 JSON 错误页，直接截断原文。
  }
  if (/^<!doctype\s+html\b|^<html\b/i.test(trimmed)) {
    const title = /<title[^>]*>([\s\S]*?)<\/title>/i
      .exec(trimmed)?.[1]
      ?.replace(/\s+/g, ' ')
      .trim();
    return `返回了 HTML 错误页${title ? `（${title.slice(0, 80)}）` : ''}，可能是限流、人机验证或网络代理拦截`;
  }
  return trimmed.replace(/\s+/g, ' ').slice(0, 200);
}

async function request<T>(
  url: string,
  init: RequestInit,
  label: string,
  timeoutMs: number,
  consume: (response: Response) => Promise<T>,
): Promise<T> {
  const timeout = withTimeout(init.signal, timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        signal: timeout.signal,
        credentials: 'omit',
        cache: 'no-store',
      });
    } catch (error) {
      if (init.signal?.aborted) throw createAbortError();
      if (timeout.didTimeout()) {
        throw new TranslationRequestError(`${label}请求超时`, {
          retryable: true,
          cause: error,
        });
      }
      throw new TranslationRequestError(
        `${label}网络请求失败${isAbortError(error) ? '' : '，请检查网络或 Endpoint'}`,
        { retryable: true, cause: error },
      );
    }

    if (!response.ok) {
      let body = '';
      try {
        body = (await response.text()).slice(0, 1000);
      } catch {
        // 忽略错误响应读取失败。
      }
      const summary = summarizeErrorBody(body);
      throw new TranslationRequestError(
        `${label}请求失败（HTTP ${response.status}）${summary ? `：${summary}` : ''}`,
        {
          status: response.status,
          retryable: response.status === 408 || response.status === 429 || response.status >= 500,
          retryAfterMs: parseRetryAfter(response.headers.get('retry-after')),
        },
      );
    }

    try {
      return await consume(response);
    } catch (error) {
      if (error instanceof TranslationRequestError) throw error;
      if (init.signal?.aborted) throw createAbortError();
      if (timeout.didTimeout()) {
        throw new TranslationRequestError(`${label}读取响应超时`, {
          retryable: true,
          cause: error,
        });
      }
      throw new TranslationRequestError(`${label}返回内容无法解析`, {
        retryable: false,
        cause: error,
      });
    }
  } finally {
    timeout.cleanup();
  }
}

export function requestJson<T>(
  url: string,
  init: RequestInit,
  label: string,
  timeoutMs = 30_000,
): Promise<T> {
  return request(url, init, label, timeoutMs, (response) => response.json() as Promise<T>);
}

export function requestText(
  url: string,
  init: RequestInit,
  label: string,
  timeoutMs = 15_000,
): Promise<string> {
  return request(url, init, label, timeoutMs, (response) => response.text());
}
