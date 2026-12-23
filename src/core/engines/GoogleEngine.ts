import type { GoogleSettings } from '@/src/types/settings';
import type {
  EngineTestResult,
  ITranslatorEngine,
  TranslateOptions,
} from '@/src/types/translation';
import { TranslationRequestError, throwIfAborted } from './errors';
import { requestJson } from './http';
import { decodeHtmlEntities, joinTranslatedChunks, splitTextIntoChunks } from './text';

const FREE_ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const OFFICIAL_ENDPOINT = 'https://translation.googleapis.com/language/translate/v2';
const FREE_MAX_CHARS = 1400;
const OFFICIAL_MAX_CHARS = 5000;

function parseFreeResponse(data: unknown): string {
  if (typeof data === 'object' && data !== null) {
    const record = data as { sentences?: unknown };
    if (Array.isArray(record.sentences)) {
      const text = record.sentences
        .map((sentence) =>
          typeof sentence === 'object' && sentence !== null
            ? (sentence as { trans?: unknown }).trans
            : undefined,
        )
        .filter((part): part is string => typeof part === 'string')
        .join('');
      if (text) return text;
    }
  }
  if (Array.isArray(data) && Array.isArray(data[0])) {
    const text = (data[0] as unknown[])
      .map((segment) => (Array.isArray(segment) ? segment[0] : undefined))
      .filter((part): part is string => typeof part === 'string')
      .join('');
    if (text) return text;
  }
  throw new Error('Google 免费接口返回格式异常');
}

/** Google 翻译：默认免费网页接口，可切换为官方 Cloud Translation v2。 */
export class GoogleEngine implements ITranslatorEngine {
  readonly id = 'google' as const;

  constructor(private readonly config: GoogleSettings) {}

  get model(): string {
    return this.config.authMode === 'official' ? 'google-cloud-v2' : 'google-web';
  }

  async translate(text: string, options: TranslateOptions): Promise<string> {
    if (!text.trim()) return text;
    throwIfAborted(options.signal);
    const configuredLimit = options.batchCharLimit ?? 3000;
    const limit =
      this.config.authMode === 'official'
        ? Math.min(configuredLimit, OFFICIAL_MAX_CHARS)
        : Math.min(configuredLimit, FREE_MAX_CHARS);
    const chunks = splitTextIntoChunks(text, limit);
    const translated: string[] = [];
    for (const chunk of chunks) {
      throwIfAborted(options.signal);
      translated.push(
        decodeHtmlEntities(
          this.config.authMode === 'official'
          ? await this.translateOfficial(chunk, options)
          : await this.translateFree(chunk, options),
        ),
      );
    }
    return joinTranslatedChunks(translated, options.to);
  }

  async translateBatch(texts: string[], options: TranslateOptions): Promise<string[]> {
    const results: string[] = [];
    for (const text of texts) {
      results.push(await this.translate(text, options));
    }
    return results;
  }

  async testConnection(signal?: AbortSignal): Promise<EngineTestResult> {
    const started = performance.now();
    await this.translate('Hello, world.', {
      from: 'en',
      to: 'zh-CN',
      signal,
      batchCharLimit: 200,
    });
    return {
      ok: true,
      latencyMs: Math.round(performance.now() - started),
      detail:
        this.config.authMode === 'official'
          ? 'Google Cloud Translation 连接成功'
          : 'Google 免费翻译接口连接成功',
    };
  }

  private async translateFree(
    text: string,
    options: TranslateOptions,
  ): Promise<string> {
    const params = new URLSearchParams({
      client: 'gtx',
      sl: options.from || 'auto',
      tl: options.to,
      dt: 't',
      dj: '1',
      q: text,
    });
    let data: unknown;
    try {
      data = await requestJson<unknown>(
        `${FREE_ENDPOINT}?${params.toString()}`,
        { method: 'GET' },
        'Google 翻译',
        25_000,
      );
    } catch (error) {
      if (error instanceof TranslationRequestError && error.status === 429) {
        throw new TranslationRequestError(
          'Google 免费翻译接口暂时被限制（HTTP 429）。请稍后重试、切换网络或代理节点，或改用 Microsoft / DeepSeek、Google Cloud 官方 Key 模式。',
          {
            status: error.status,
            retryable: true,
            retryAfterMs: error.retryAfterMs,
            cause: error,
          },
        );
      }
      throw error;
    }
    try {
      return parseFreeResponse(data);
    } catch (error) {
      throw new TranslationRequestError('Google 翻译返回格式异常', {
        retryable: false,
        cause: error,
      });
    }
  }

  private async translateOfficial(
    text: string,
    options: TranslateOptions,
  ): Promise<string> {
    if (!this.config.apiKey.trim()) {
      throw new TranslationRequestError('Google 官方模式尚未填写 API Key', {
        retryable: false,
      });
    }
    const body: Record<string, unknown> = {
      q: [text],
      target: options.to,
      format: 'text',
    };
    if (options.from && options.from !== 'auto') body.source = options.from;
    const url = `${OFFICIAL_ENDPOINT}?key=${encodeURIComponent(this.config.apiKey)}`;
    const data = await requestJson<{
      data?: { translations?: { translatedText?: unknown }[] };
    }>(
      url,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: options.signal,
      },
      'Google Cloud Translation',
      30_000,
    );
    const translated = data.data?.translations?.[0]?.translatedText;
    if (typeof translated !== 'string') {
      throw new TranslationRequestError('Google Cloud Translation 返回格式异常', {
        retryable: false,
      });
    }
    return translated;
  }
}
