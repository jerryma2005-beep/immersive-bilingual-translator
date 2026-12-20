import Dexie, { type Table } from 'dexie';
import type { EngineId } from '@/src/types';

export interface TranslationCacheRow {
  /** `${engine}|${model}|${targetLang}|${sha256(text)}` */
  key: string;
  engine: EngineId;
  model: string;
  targetLang: string;
  hash: string;
  text: string;
  translation: string;
  createdAt: number;
}

class TranslationCacheDatabase extends Dexie {
  translations!: Table<TranslationCacheRow, string>;

  constructor() {
    super('myImmersiveTranslate');
    this.version(1).stores({
      translations: 'key, engine, model, targetLang, createdAt',
    });
  }
}

let database: TranslationCacheDatabase | null = null;

/** 仅在 Background 中使用；懒加载，避免模块导入时就打开 IndexedDB。 */
export function getTranslationDatabase(): TranslationCacheDatabase {
  database ??= new TranslationCacheDatabase();
  return database;
}

export function closeTranslationDatabase(): Promise<void> {
  if (!database) return Promise.resolve();
  const closing = database.close();
  database = null;
  return Promise.resolve(closing);
}
