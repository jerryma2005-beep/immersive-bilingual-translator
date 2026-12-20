import type { EngineId } from '@/src/types/settings';
import type { TranslationPurpose } from '@/src/types/translation';
import { AppError } from '@/src/utils/errors';

const MAX_TEXTS_PER_REQUEST = 500;
const MAX_TOTAL_CHARS_PER_REQUEST = 200_000;

export interface TranslationRequestInput {
  requestId: string;
  texts: string[];
  from?: string;
  to?: string;
  purpose?: TranslationPurpose;
  title?: string;
}

/** 单次引擎批次的条数：Google 逐段并发；DeepSeek 字幕按 25 句编号批处理。 */
export function maxItemsFor(engineId: EngineId, purpose?: TranslationPurpose): number {
  if (engineId === 'google') return 1;
  return engineId === 'deepseek' && purpose === 'subtitle' ? 25 : 20;
}

export function validateTranslationInput(input: TranslationRequestInput): void {
  if (!input.requestId || input.requestId.length > 128) {
    throw new AppError('INVALID_PAYLOAD', 'requestId 不能为空且不得超过 128 字符');
  }
  if (!Array.isArray(input.texts) || input.texts.length > MAX_TEXTS_PER_REQUEST) {
    throw new AppError('INVALID_PAYLOAD', `texts 必须是最多 ${MAX_TEXTS_PER_REQUEST} 项的字符串数组`);
  }
  let total = 0;
  for (const text of input.texts) {
    if (typeof text !== 'string') throw new AppError('INVALID_PAYLOAD', 'texts 中每一段都必须是字符串');
    total += text.length;
  }
  if (total > MAX_TOTAL_CHARS_PER_REQUEST) {
    throw new AppError('INVALID_PAYLOAD', '单次翻译请求的文本总量过大，请分批发送');
  }
  if (input.from !== undefined && (typeof input.from !== 'string' || input.from.length > 40)) {
    throw new AppError('INVALID_PAYLOAD', 'from 语言代码不合法');
  }
  if (input.to !== undefined && (typeof input.to !== 'string' || input.to.length > 40)) {
    throw new AppError('INVALID_PAYLOAD', 'to 语言代码不合法');
  }
  if (input.purpose !== undefined && input.purpose !== 'subtitle' && input.purpose !== 'manga') {
    throw new AppError('INVALID_PAYLOAD', '暂不支持该翻译语境');
  }
  if (input.title !== undefined && (typeof input.title !== 'string' || input.title.length > 500)) {
    throw new AppError('INVALID_PAYLOAD', '视频标题不合法');
  }
}
