import type { DeepSeekSettings } from '@/src/types/settings';
import type {
  EngineTestResult,
  ITranslatorEngine,
  TranslateOptions,
} from '@/src/types/translation';
import { TranslationRequestError, throwIfAborted } from './errors';
import { requestJson } from './http';
import { BatchFormatError, parseBatchContent } from './DeepSeekProtocol';
import {
  buildDeepSeekBatchMessages,
  buildDeepSeekSingleMessages,
  deepSeekBatchLimit,
  type ChatMessage,
} from './DeepSeekPrompts';
import { joinTranslatedChunks, packBatches, splitTextIntoChunks } from './text';

interface ChatCompletionResponse {
  choices?: { message?: { content?: unknown } }[];
}

function buildEndpoint(baseUrl: string): string {
  const base = baseUrl.trim().replace(/\/+$/, '');
  if (/\/chat\/completions$/i.test(base)) return base;
  if (/\/v1$/i.test(base)) return `${base}/chat/completions`;
  return `${base}/v1/chat/completions`;
}

function extractContent(data: ChatCompletionResponse): string | null {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const parts = content
      .map((part) =>
        typeof part === 'object' && part !== null && typeof (part as { text?: unknown }).text === 'string'
          ? (part as { text: string }).text
          : '',
      )
      .join('');
    return parts || null;
  }
  return null;
}

/** DeepSeek：OpenAI 兼容 /v1/chat/completions，BYOK，XML 编号批量与逐段降级。 */
export class DeepSeekEngine implements ITranslatorEngine {
  readonly id = 'deepseek' as const;

  constructor(private readonly config: DeepSeekSettings) {}

  get model(): string {
    return this.config.model;
  }

  async translate(text: string, options: TranslateOptions): Promise<string> {
    if (!text.trim()) return text;
    throwIfAborted(options.signal);
    const limit = Math.max(200, options.batchCharLimit ?? 3000);
    const chunks = splitTextIntoChunks(text, limit);
    if (chunks.length === 1) return this.requestSingle(text, options);
    const translated: string[] = [];
    for (const chunk of chunks) {
      throwIfAborted(options.signal);
      translated.push(await this.requestSingle(chunk, options));
    }
    return joinTranslatedChunks(translated, options.to);
  }

  async translateBatch(texts: string[], options: TranslateOptions): Promise<string[]> {
    if (texts.length === 0) return [];
    const limit = Math.max(200, options.batchCharLimit ?? 3000);
    const owners = texts.map((text, index) => ({
      index,
      text,
      chunks: text.trim() ? splitTextIntoChunks(text, limit) : [],
      translated: [] as string[],
    }));
    const segments: { owner: number; chunk: number; text: string }[] = [];
    owners.forEach((owner, ownerIndex) => {
      owner.chunks.forEach((text, chunk) => {
        segments.push({ owner: ownerIndex, chunk, text });
      });
    });
    const batches = packBatches(
      segments.map((segment) => segment.text),
      limit,
      deepSeekBatchLimit(options),
    );
    for (const batch of batches) {
      throwIfAborted(options.signal);
      const batchTexts = batch.texts;
      let translated: string[];
      if (batchTexts.length === 1 && segments[batch.start]?.text === batchTexts[0]) {
        // 单段无需编号协议；仍走同一翻译入口。
        const segment = segments[batch.start];
        if (!segment) continue;
        translated = [await this.translateTextChunk(segment.text, options)];
      } else {
        translated = await this.requestBatchWithFallback(batchTexts, options);
      }
      if (translated.length !== batchTexts.length) {
        throw new TranslationRequestError('DeepSeek 批量译文数量不匹配', { retryable: false });
      }
      translated.forEach((text, offset) => {
        const segment = segments[(batch.start ?? 0) + offset];
        if (segment) owners[segment.owner]?.translated.push(text);
      });
    }
    return owners.map((owner) => {
      if (!owner.text.trim()) return owner.text;
      return joinTranslatedChunks(owner.translated, options.to);
    });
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
      detail: `DeepSeek 连接成功（${this.config.model}）`,
    };
  }

  private async translateTextChunk(text: string, options: TranslateOptions): Promise<string> {
    const content = await this.requestChat(
      buildDeepSeekSingleMessages(this.config, text, options),
      options.signal,
    );
    if (content === null || !content.trim()) {
      throw new TranslationRequestError('DeepSeek 未返回译文', { retryable: false });
    }
    return content.trim();
  }

  private async requestSingle(text: string, options: TranslateOptions): Promise<string> {
    return this.translateTextChunk(text, options);
  }

  private async requestBatch(texts: string[], options: TranslateOptions): Promise<string[]> {
    const content = await this.requestChat(
      buildDeepSeekBatchMessages(this.config, texts, options),
      options.signal,
    );
    if (content === null) throw new BatchFormatError('DeepSeek 未返回内容');
    return parseBatchContent(content, texts.length);
  }

  private async requestBatchWithFallback(
    texts: string[],
    options: TranslateOptions,
  ): Promise<string[]> {
    try {
      return await this.requestBatch(texts, options);
    } catch (error) {
      if (!(error instanceof BatchFormatError)) throw error;
      const results: string[] = [];
      for (const text of texts) {
        throwIfAborted(options.signal);
        results.push(await this.translateTextChunk(text, options));
      }
      return results;
    }
  }

  private async requestChat(
    messages: ChatMessage[],
    signal?: AbortSignal,
  ): Promise<string | null> {
    if (!this.config.apiKey.trim()) {
      throw new TranslationRequestError('DeepSeek 尚未填写 API Key', { retryable: false });
    }
    const endpoint = buildEndpoint(this.config.baseUrl);
    if (!/^https?:\/\//i.test(endpoint)) {
      throw new TranslationRequestError('DeepSeek Base URL 必须以 http:// 或 https:// 开头', {
        retryable: false,
      });
    }
    let data: ChatCompletionResponse;
    try {
      data = await requestJson<ChatCompletionResponse>(
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.config.apiKey.trim()}`,
          },
          body: JSON.stringify({
            model: this.config.model,
            messages,
            stream: false,
          }),
          signal,
        },
        'DeepSeek 翻译',
        60_000,
      );
    } catch (error) {
      if (
        error instanceof TranslationRequestError &&
        (error.status === 400 || error.status === 404) &&
        /model/i.test(error.message)
      ) {
        throw new TranslationRequestError(
          `${error.message}。请检查 Model ID：DeepSeek 官方 API 可使用 deepseek-flash（即 V4.1-Flash-1214）或 deepseek-v4-pro；旧 deepseek-chat / deepseek-reasoner 已停用。`,
          { status: error.status, retryable: false },
        );
      }
      throw error;
    }
    return extractContent(data);
  }
}
