import type { EngineId } from '@/src/types';
import { getErrorMessage } from '@/src/utils/errors';
import {
  getTranslationDatabase,
  type TranslationCacheRow,
} from './db';

export async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function buildCacheKey(
  engine: EngineId,
  model: string,
  targetLang: string,
  text: string,
): Promise<string> {
  return `${engine}|${model}|${targetLang}|${await sha256Hex(text)}`;
}

/** 批量查缓存：返回 text → translation；命中校验原始文本，避免极端哈希碰撞。 */
export async function getCachedTranslations(
  engine: EngineId,
  model: string,
  targetLang: string,
  texts: string[],
): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  if (texts.length === 0) return found;
  try {
    const keys = await Promise.all(
      texts.map((text) => buildCacheKey(engine, model, targetLang, text)),
    );
    const rows = await getTranslationDatabase().translations.bulkGet(keys);
    rows.forEach((row, index) => {
      const text = texts[index];
      if (
        row &&
        text !== undefined &&
        row.text === text &&
        typeof row.translation === 'string'
      ) {
        found.set(text, row.translation);
      }
    });
  } catch (error) {
    // 缓存不可用时降级为直接请求翻译，绝不阻断主流程。
    console.warn('[cache] 读取缓存失败：', getErrorMessage(error));
  }
  return found;
}

export async function putCachedTranslations(
  engine: EngineId,
  model: string,
  targetLang: string,
  entries: { text: string; translation: string }[],
): Promise<void> {
  if (entries.length === 0) return;
  try {
    const rows = await Promise.all(
      entries.map(async (entry): Promise<TranslationCacheRow> => {
        const hash = await sha256Hex(entry.text);
        return {
          key: `${engine}|${model}|${targetLang}|${hash}`,
          engine,
          model,
          targetLang,
          hash,
          text: entry.text,
          translation: entry.translation,
          createdAt: Date.now(),
        };
      }),
    );
    await getTranslationDatabase().translations.bulkPut(rows);
  } catch (error) {
    console.warn('[cache] 写入缓存失败：', getErrorMessage(error));
  }
}
