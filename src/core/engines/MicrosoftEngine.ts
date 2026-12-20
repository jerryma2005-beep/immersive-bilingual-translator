import type { MicrosoftSettings } from '@/src/types/settings';
import type {
  EngineTestResult,
  ITranslatorEngine,
  TranslateOptions,
} from '@/src/types/translation';
import { TranslationRequestError, throwIfAborted } from './errors';
import { requestJson } from './http';
import {
  decodeHtmlEntities,
  escapeHtmlText,
  joinTranslatedChunks,
  normalizeMicrosoftLanguage,
  splitTextIntoChunks,
} from './text';

// 2026-07 上游移除了旧的 edge.microsoft.com/translate/auth + JWT 流程（返回 404）。
// 免 Key 模式改用同一官方域下无需鉴权的 translatetext 端点。
const EDGE_FREE_URL = 'https://edge.microsoft.com/translate/translatetext';
const AZURE_TRANSLATE_URL = 'https://api.cognitive.microsofttranslator.com/translate';

interface MicrosoftTranslationItem {
  translations?: { text?: unknown; to?: unknown }[];
}

/** Microsoft 翻译：Edge 免 Key 文本接口，或 Azure Translator Key + Region。 */
export class MicrosoftEngine implements ITranslatorEngine {
  readonly id = 'microsoft' as const;

  constructor(private readonly config: MicrosoftSettings) {}

  get model(): string {
    return this.config.authMode === 'azure' ? 'azure-translator' : 'edge-translatetext';
  }

  async translate(text: string, options: TranslateOptions): Promise<string> {
    if (!text.trim()) return text;
    throwIfAborted(options.signal);
    const limit = Math.max(200, options.batchCharLimit ?? 3000);
    const chunks = splitTextIntoChunks(text, limit);
    if (chunks.length === 1) {
      return (await this.requestBatch([text], options))[0] ?? '';
    }
    const parts: string[] = [];
    for (const chunk of chunks) {
      throwIfAborted(options.signal);
      parts.push((await this.requestBatch([chunk], options))[0] ?? '');
    }
    return joinTranslatedChunks(parts, options.to);
  }

  async translateBatch(texts: string[], options: TranslateOptions): Promise<string[]> {
    if (texts.length === 0) return [];
    const limit = Math.max(200, options.batchCharLimit ?? 3000);
    if (texts.some((text) => text.length > limit)) {
      const results: string[] = [];
      for (const text of texts) results.push(await this.translate(text, options));
      return results;
    }
    const positions: number[] = [];
    const payload: string[] = [];
    texts.forEach((text, index) => {
      if (text.trim()) {
        positions.push(index);
        payload.push(text);
      }
    });
    if (payload.length === 0) return [...texts];
    const translated = await this.requestBatch(payload, options);
    const output = [...texts];
    positions.forEach((position, index) => {
      const value = translated[index];
      if (typeof value === 'string') output[position] = value;
    });
    return output;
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
        this.config.authMode === 'azure'
          ? 'Azure Translator 连接成功'
          : 'Microsoft Edge 免 Key 翻译连接成功',
    };
  }

  private async requestBatch(
    texts: string[],
    options: TranslateOptions,
  ): Promise<string[]> {
    const target = normalizeMicrosoftLanguage(options.to);
    if (!target) {
      throw new TranslationRequestError('Microsoft 翻译缺少目标语言', {
        retryable: false,
      });
    }
    const source = normalizeMicrosoftLanguage(options.from || 'auto');
    const isAzure = this.config.authMode === 'azure';
    if (isAzure && !this.config.apiKey.trim()) {
      throw new TranslationRequestError('Azure 模式尚未填写 Translator Key', {
        retryable: false,
      });
    }

    let data: MicrosoftTranslationItem[];
    if (isAzure) {
      const params = new URLSearchParams({
        'api-version': '3.0',
        to: target,
        textType: 'plain',
      });
      if (source) params.set('from', source);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Ocp-Apim-Subscription-Key': this.config.apiKey.trim(),
      };
      if (this.config.region.trim()) {
        headers['Ocp-Apim-Subscription-Region'] = this.config.region.trim();
      }
      data = await requestJson<MicrosoftTranslationItem[]>(
        `${AZURE_TRANSLATE_URL}?${params.toString()}`,
        {
          method: 'POST',
          headers,
          body: JSON.stringify(texts.map((Text) => ({ Text }))),
          signal: options.signal,
        },
        'Azure Translator',
        30_000,
      );
    } else {
      const params = new URLSearchParams({
        from: source,
        to: target,
        isEnterpriseClient: 'false',
      });
      data = await requestJson<MicrosoftTranslationItem[]>(
        `${EDGE_FREE_URL}?${params.toString()}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // 该端点始终运行 HTML tag aligner，输入需要转义，返回也要解码一次。
          body: JSON.stringify(texts.map(escapeHtmlText)),
          signal: options.signal,
        },
        'Microsoft Edge 翻译',
        30_000,
      );
    }

    if (!Array.isArray(data) || data.length !== texts.length) {
      throw new TranslationRequestError('Microsoft 翻译返回格式异常：数量不匹配', {
        retryable: false,
      });
    }
    return data.map((item) => {
      const text = item?.translations?.[0]?.text;
      if (typeof text !== 'string') {
        throw new TranslationRequestError('Microsoft 翻译返回格式异常：缺少译文', {
          retryable: false,
        });
      }
      return isAzure ? text : decodeHtmlEntities(text);
    });
  }
}
