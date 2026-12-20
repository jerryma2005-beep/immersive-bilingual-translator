import { engineManager } from '@/src/core/engines/EngineManager';
import { isAbortError } from '@/src/core/engines/errors';
import { isEngineId } from '@/src/config/options';
import type { EngineTestResult, TranslationBatchResult } from '@/src/types/translation';
import { isRecord } from '@/src/types/messages';
import { AppError, getErrorMessage } from '@/src/utils/errors';

function invalid(message: string): never {
  throw new AppError('INVALID_PAYLOAD', message);
}

/** Background 统一代理翻译请求；页面永远不能自定义引擎凭据或 Endpoint。 */
export async function translateTexts(payload: unknown): Promise<TranslationBatchResult> {
  if (!isRecord(payload)) invalid('translation/translate 的 payload 必须是对象');
  const { requestId, texts, from, to, purpose, title } = payload;
  if (typeof requestId !== 'string' || !requestId || requestId.length > 128) {
    invalid('requestId 不合法');
  }
  if (!Array.isArray(texts) || texts.length > 500) invalid('texts 必须是最多 500 项的数组');
  if (!texts.every((text): text is string => typeof text === 'string')) {
    invalid('texts 只能包含字符串');
  }
  if (from !== undefined && (typeof from !== 'string' || from.length > 40)) invalid('from 不合法');
  if (to !== undefined && (typeof to !== 'string' || to.length > 40)) invalid('to 不合法');
  if (purpose !== undefined && purpose !== 'subtitle' && purpose !== 'manga') {
    invalid('purpose 仅支持 subtitle 或 manga');
  }
  if (title !== undefined && (typeof title !== 'string' || title.length > 500)) {
    invalid('title 不合法');
  }
  try {
    return await engineManager.translate({
      requestId,
      texts,
      ...(typeof from === 'string' ? { from } : {}),
      ...(typeof to === 'string' ? { to } : {}),
      ...(purpose === 'subtitle' || purpose === 'manga' ? { purpose } : {}),
      ...(typeof title === 'string' ? { title } : {}),
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (isAbortError(error)) throw new AppError('CANCELLED', '翻译已取消');
    throw new AppError('TRANSLATION_FAILED', getErrorMessage(error));
  }
}

export function cancelTranslation(payload: unknown): { cancelled: boolean } {
  if (!isRecord(payload)) invalid('translation/cancel 的 payload 必须是对象');
  const requestId = payload.requestId;
  if (typeof requestId !== 'string' || !requestId || requestId.length > 128) {
    invalid('requestId 不合法');
  }
  return { cancelled: engineManager.cancel(requestId) };
}

export async function testConfiguredEngine(payload: unknown): Promise<EngineTestResult> {
  if (!isRecord(payload) || !isEngineId(payload.engine)) {
    invalid('engine/test 需要合法的 engine 字段');
  }
  return engineManager.testEngine(payload.engine);
}
