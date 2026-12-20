import type { PdfProgressListener } from '@/src/types/pdf';
import type { TranslationBatchResult } from '@/src/types/translation';
import { sendRuntimeMessage } from '@/src/utils/messaging';

export interface PdfBatchRequest {
  requestId: string;
  texts: string[];
  from: string;
  to: string;
}

export type PdfBatchTranslator = (request: PdfBatchRequest) => Promise<TranslationBatchResult>;

export interface TranslateParagraphsOptions {
  from: string;
  to: string;
  signal?: AbortSignal;
  batchSize?: number;
  onProgress?: PdfProgressListener;
  translateBatch?: PdfBatchTranslator;
}

function newRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `pdf-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function abortedError(): DOMException {
  return new DOMException('PDF 翻译已取消', 'AbortError');
}

async function defaultTranslateBatch(request: PdfBatchRequest): Promise<TranslationBatchResult> {
  return sendRuntimeMessage('translation/translate', {
    requestId: request.requestId,
    texts: request.texts,
    from: request.from,
    to: request.to,
  });
}

function cancelRemote(requestId: string): void {
  void sendRuntimeMessage('translation/cancel', { requestId }).catch(() => undefined);
}

/**
 * 逐批调用已配置的翻译内核（通过 Background），按段落 id 返回译文。
 * 取消时立即向 Background 发送 translation/cancel，并忽略已经发出的批次结果。
 */
export async function translatePdfParagraphs(
  paragraphs: ReadonlyArray<{ id: string; text: string; locked: boolean }>,
  options: TranslateParagraphsOptions,
): Promise<Map<string, string>> {
  const { from, to, signal, batchSize = 20, onProgress } = options;
  const translateBatch = options.translateBatch ?? defaultTranslateBatch;
  const targets = paragraphs.filter((paragraph) => !paragraph.locked && paragraph.text.trim());
  const total = targets.length;
  const translations = new Map<string, string>();
  if (total === 0 || batchSize <= 0) {
    onProgress?.({ phase: 'translating', completed: 0, total: 0, message: '没有需要翻译的段落' });
    return translations;
  }
  onProgress?.({ phase: 'translating', completed: 0, total, message: `准备翻译 ${total} 段` });

  for (let start = 0; start < total; start += batchSize) {
    if (signal?.aborted) throw abortedError();
    const batch = targets.slice(start, start + batchSize);
    const requestId = newRequestId();
    const onAbort = (): void => cancelRemote(requestId);
    signal?.addEventListener('abort', onAbort, { once: true });
    try {
      const result = await translateBatch({
        requestId,
        texts: batch.map((paragraph) => paragraph.text),
        from,
        to,
      });
      if (signal?.aborted) throw abortedError();
      if (!Array.isArray(result.translations) || result.translations.length !== batch.length) {
        throw new Error('翻译服务返回的段落数量与请求不一致');
      }
      batch.forEach((paragraph, index) => {
        const translated = result.translations[index];
        if (typeof translated !== 'string') {
          throw new Error(`第 ${start + index + 1} 段没有返回有效译文`);
        }
        translations.set(paragraph.id, translated.trim());
      });
      onProgress?.({
        phase: 'translating',
        completed: Math.min(total, start + batch.length),
        total,
        message: `翻译段落 ${Math.min(total, start + batch.length)}/${total}`,
      });
    } finally {
      signal?.removeEventListener('abort', onAbort);
    }
  }
  return translations;
}
