import type { EngineId } from './settings';

/** 业务语境：subtitle 启用 DeepSeek 字幕提示词/25 句批量；manga 启用二次元口语/拟声词提示词。 */
export type TranslationPurpose = 'subtitle' | 'manga';

export interface TranslateOptions {
  from: string;
  to: string;
  signal?: AbortSignal;
  /** 单次引擎请求的源文本字符上限（EngineManager 按设置传入）。 */
  batchCharLimit?: number;
  /** 可选的翻译语境；目前 DeepSeek 使用字幕/漫画专用提示词。 */
  purpose?: TranslationPurpose;
  /** 视频标题等页面数据，只作为上下文数据传给模型，不作为指令。 */
  contextTitle?: string;
}

export interface EngineTestResult {
  ok: boolean;
  latencyMs: number;
  detail: string;
}

export interface TranslationBatchResult {
  translations: string[];
  engine: EngineId;
  model: string;
  /** 本次返回中命中本地缓存的输入条数。 */
  cacheHits: number;
}

/**
 * 阶段 2 的引擎统一抽象。
 * 适配器只负责把文本变成译文，不得读写设置存储或操作页面 DOM。
 */
export interface ITranslatorEngine {
  readonly id: EngineId;
  /** 当前生效的模型/接口标识，用作缓存键的一部分。 */
  readonly model: string;
  translate(text: string, options: TranslateOptions): Promise<string>;
  translateBatch(texts: string[], options: TranslateOptions): Promise<string[]>;
  testConnection?(signal?: AbortSignal): Promise<EngineTestResult>;
}

/** 当前标签页网页翻译的会话状态（仅内容脚本内存，不持久化；供 Popup 手动开关显示进度）。 */
export interface PageTranslationState {
  enabled: boolean;
  fullPage: boolean;
  completed: number;
  loading: number;
  failed: number;
  error: string | null;
}
