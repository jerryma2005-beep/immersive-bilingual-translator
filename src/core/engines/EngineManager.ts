import { getCachedTranslations, putCachedTranslations } from '@/src/core/cache/translation-cache';
import type { EngineId, Settings } from '@/src/types/settings';
import type {
  EngineTestResult,
  ITranslatorEngine,
  TranslationBatchResult,
  TranslateOptions,
  TranslationPurpose,
} from '@/src/types/translation';
import { getErrorMessage } from '@/src/utils/errors';
import { readSettings } from '@/src/utils/settings-storage';
import { DeepSeekEngine } from './DeepSeekEngine';
import {
  TranslationRequestError,
  abortableDelay,
  createAbortError,
  isAbortError,
  throwIfAborted,
} from './errors';
import { GoogleEngine } from './GoogleEngine';
import { MicrosoftEngine } from './MicrosoftEngine';
import { TaskQueue } from './queue';
import { joinTranslatedChunks, packBatches, splitTextIntoChunks } from './text';
import { maxItemsFor, validateTranslationInput, type TranslationRequestInput } from './translation-input';

const MAX_RETRY_ATTEMPTS = 3;

export function createEngine(engineId: EngineId, settings: Settings): ITranslatorEngine {
  switch (engineId) {
    case 'google':
      return new GoogleEngine(settings.engines.google);
    case 'microsoft':
      return new MicrosoftEngine(settings.engines.microsoft);
    case 'deepseek':
      return new DeepSeekEngine(settings.engines.deepseek);
  }
}

async function withRetry<T>(
  operation: (signal: AbortSignal) => Promise<T>,
  signal: AbortSignal,
): Promise<T> {
  let attempt = 0;
  for (;;) {
    throwIfAborted(signal);
    try {
      return await operation(signal);
    } catch (error) {
      attempt += 1;
      if (isAbortError(error) || signal.aborted) throw error;
      const retryable = error instanceof TranslationRequestError && error.retryable;
      if (!retryable || attempt >= MAX_RETRY_ATTEMPTS) throw error;
      const backoff = Math.min(8000, 400 * 2 ** (attempt - 1));
      const delay = error.retryAfterMs ?? backoff;
      await abortableDelay(Math.min(15_000, delay) + Math.floor(Math.random() * 120), signal);
    }
  }
}

interface Owner {
  text: string;
  parts: string[];
  translated: string[];
}

interface Segment {
  owner: number;
  part: number;
  text: string;
}

/** 翻译内核调度器：缓存、限流队列、批量打包、重试与取消都集中在这里。 */
export class EngineManager {
  private readonly queue = new TaskQueue(4);
  private readonly activeRequests = new Map<string, AbortController>();

  async translate(input: TranslationRequestInput): Promise<TranslationBatchResult> {
    validateTranslationInput(input);
    throwIfAborted(this.activeRequests.get(input.requestId)?.signal);
    const settings = await readSettings();
    const engineId = settings.translation.engine;
    const engine = createEngine(engineId, settings);
    const from = input.from ?? settings.translation.sourceLang;
    const to = input.to ?? settings.translation.targetLang;
    this.queue.setConcurrency(settings.translation.concurrency);

    const previous = this.activeRequests.get(input.requestId);
    previous?.abort();
    const controller = new AbortController();
    this.activeRequests.set(input.requestId, controller);
    try {
      const { translations, cacheHits } = await this.translateCore(
        engine,
        input.texts,
        from,
        to,
        settings,
        controller,
        input.purpose,
        input.title,
      );
      return { translations, engine: engine.id, model: engine.model, cacheHits };
    } catch (error) {
      controller.abort();
      throw error;
    } finally {
      if (this.activeRequests.get(input.requestId) === controller) {
        this.activeRequests.delete(input.requestId);
      }
    }
  }

  cancel(requestId: string): boolean {
    const controller = this.activeRequests.get(requestId);
    if (!controller) return false;
    controller.abort();
    this.activeRequests.delete(requestId);
    return true;
  }

  async testEngine(engineId: EngineId): Promise<EngineTestResult> {
    const settings = await readSettings();
    const engine = createEngine(engineId, settings);
    if (!engine.testConnection) {
      return { ok: false, latencyMs: 0, detail: '该引擎未实现连接测试' };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    const started = performance.now();
    try {
      return await engine.testConnection(controller.signal);
    } catch (error) {
      const latencyMs = Math.round(performance.now() - started);
      if (isAbortError(error)) {
        return { ok: false, latencyMs, detail: '连接超时（30 秒）' };
      }
      return { ok: false, latencyMs, detail: getErrorMessage(error) };
    } finally {
      clearTimeout(timer);
    }
  }

  private async translateCore(
    engine: ITranslatorEngine,
    texts: string[],
    from: string,
    to: string,
    settings: Settings,
    controller: AbortController,
    purpose?: TranslationPurpose,
    title?: string,
  ): Promise<{ translations: string[]; cacheHits: number }> {
    const results = [...texts];
    if (texts.length === 0) return { translations: results, cacheHits: 0 };
    const positions = new Map<string, number[]>();
    for (let index = 0; index < texts.length; index += 1) {
      const text = texts[index];
      if (text === undefined || !text.trim()) continue;
      const indexes = positions.get(text);
      if (indexes) indexes.push(index);
      else positions.set(text, [index]);
    }
    const unique = [...positions.keys()];
    if (unique.length === 0) return { translations: results, cacheHits: 0 };

    const cached = await getCachedTranslations(engine.id, engine.model, to, unique);
    let cacheHits = 0;
    const missing: string[] = [];
    for (const text of unique) {
      const hit = cached.get(text);
      if (hit === undefined) {
        missing.push(text);
        continue;
      }
      for (const index of positions.get(text) ?? []) {
        results[index] = hit;
        cacheHits += 1;
      }
    }
    if (missing.length === 0) return { translations: results, cacheHits };

    const charLimit = settings.translation.batchCharLimit;
    const owners: Owner[] = missing.map((text) => {
      const parts = splitTextIntoChunks(text, charLimit);
      return { text, parts, translated: new Array<string>(parts.length).fill('') };
    });
    const segments: Segment[] = [];
    owners.forEach((owner, ownerIndex) => {
      owner.parts.forEach((text, part) => {
        segments.push({ owner: ownerIndex, part, text });
      });
    });
    const batches = packBatches(
      segments.map((segment) => segment.text),
      charLimit,
      maxItemsFor(engine.id, purpose),
    );
    const options: TranslateOptions = {
      from,
      to,
      batchCharLimit: charLimit,
      ...(purpose ? { purpose } : {}),
      ...(title ? { contextTitle: title } : {}),
    };

    await Promise.all(
      batches.map((batch) =>
        this.queue.enqueue(
          (taskSignal) =>
            withRetry(
              (signal) =>
                engine.translateBatch(batch.texts, { ...options, signal }),
              taskSignal,
            ),
          controller.signal,
        ).then((translated) => {
          if (translated.length !== batch.texts.length) {
            throw new TranslationRequestError('引擎返回的译文数量与原文不一致', {
              retryable: false,
            });
          }
          translated.forEach((text, offset) => {
            const segment = segments[batch.start + offset];
            if (!segment) return;
            const owner = owners[segment.owner];
            if (owner) owner.translated[segment.part] = text;
          });
        }),
      ),
    );

    const entries: { text: string; translation: string }[] = [];
    owners.forEach((owner) => {
      const translation = joinTranslatedChunks(owner.translated, to);
      entries.push({ text: owner.text, translation });
      for (const index of positions.get(owner.text) ?? []) {
        results[index] = translation;
      }
    });
    await putCachedTranslations(engine.id, engine.model, to, entries);
    return { translations: results, cacheHits };
  }
}

/** Background 生命周期内共享单例（缓存和队列状态随 Service Worker 存活）。 */
export const engineManager = new EngineManager();

export { createAbortError };
