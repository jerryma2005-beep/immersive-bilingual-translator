import { AppError, getErrorMessage } from '@/src/utils/errors';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import type { SubtitleSentence } from './segmenter';

/** 每次 Background 请求 25 句带编号上下文的字幕句子（DeepSeek 再按同一上限打包）。 */
const SUBTITLE_BATCH_SIZE = 25;

export interface SubtitleTranslationRequest {
  /** 请求 ID 前缀，带上视频/加载代次，最长不超过约 60 字符。 */
  prefix: string;
  sentences: readonly SubtitleSentence[];
  from: string;
  to: string;
  title: string;
}

export interface SubtitleTranslationCallbacks {
  isCurrent: () => boolean;
  onBatch: (updates: readonly { index: number; translation: string }[]) => void;
  onComplete: () => void;
  onError: (message: string) => void;
}

/** 字幕翻译批次运行器：顺序发送 25 句一批的 Background 请求，支持取消与错误回调。 */
export class SubtitleTranslationRunner {
  private generation = 0;
  private readonly activeRequestIds = new Set<string>();

  start(request: SubtitleTranslationRequest, callbacks: SubtitleTranslationCallbacks): void {
    this.cancel();
    const generation = this.generation;
    void this.run(generation, request, callbacks);
  }

  cancel(): void {
    this.generation += 1;
    for (const requestId of this.activeRequestIds) {
      void sendRuntimeMessage('translation/cancel', { requestId }).catch(() => undefined);
    }
    this.activeRequestIds.clear();
  }

  private async run(
    generation: number,
    request: SubtitleTranslationRequest,
    callbacks: SubtitleTranslationCallbacks,
  ): Promise<void> {
    const current = (): boolean => generation === this.generation && callbacks.isCurrent();
    if (!current()) return;
    for (let start = 0; start < request.sentences.length; start += SUBTITLE_BATCH_SIZE) {
      if (!current()) return;
      const batch = request.sentences.slice(start, start + SUBTITLE_BATCH_SIZE);
      const requestId = `${request.prefix}-${start}`;
      this.activeRequestIds.add(requestId);
      try {
        const result = await sendRuntimeMessage('translation/translate', {
          requestId,
          texts: batch.map((sentence) => sentence.text),
          from: request.from,
          to: request.to,
          purpose: 'subtitle',
          title: request.title,
        });
        if (!current()) return;
        if (result.translations.length !== batch.length) {
          throw new Error('翻译引擎返回的字幕译文数量与原文不一致');
        }
        callbacks.onBatch(
          batch.map((sentence, offset) => ({
            index: sentence.index,
            translation: result.translations[offset] ?? '',
          })),
        );
      } catch (error) {
        if (!current()) return;
        if (error instanceof AppError && error.code === 'CANCELLED') return;
        callbacks.onError(`字幕翻译失败：${getErrorMessage(error)}`);
        return;
      } finally {
        this.activeRequestIds.delete(requestId);
      }
    }
    if (current()) callbacks.onComplete();
  }
}
