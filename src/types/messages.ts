import type {
  EngineId,
  PublicSettings,
  PublicSettingsPatch,
  Settings,
  SettingsPatch,
} from './settings';
import type { EngineTestResult, PageTranslationState, TranslationBatchResult } from './translation';
import type { ImageTranslateResult } from './image';
import type { YoutubeSubtitleSnapshot } from './youtube';

/** 请求 → 响应协议表。新增消息必须先在这里登记。 */
export interface MessageMap {
  'app/ping': {
    request: { nonce: string };
    response: { nonce: string; receivedAt: number; version: string };
  };
  /** 私有配置：仅扩展页面可调用。 */
  'settings/get': { request: null; response: Settings };
  'settings/update': { request: { patch: SettingsPatch }; response: Settings };
  'settings/reset': { request: null; response: Settings };
  /** 公开配置：Content Script 与 Popup 使用。 */
  'settings/get-public': { request: null; response: PublicSettings };
  'settings/update-public': {
    request: { patch: PublicSettingsPatch };
    response: PublicSettings;
  };
  /** 任意扩展上下文可请求；由 Background 统一选择引擎与密钥。 */
  'translation/translate': {
    request: {
      requestId: string;
      texts: string[];
      from?: string;
      to?: string;
      /** 'subtitle' 或 'manga'；用于 DeepSeek 的字幕/漫画语境提示词。 */
      purpose?: 'subtitle' | 'manga';
      /** 视频标题等上下文数据（仅字幕语境使用）。 */
      title?: string;
    };
    response: TranslationBatchResult;
  };
  'translation/cancel': {
    request: { requestId: string };
    response: { cancelled: boolean };
  };
  /** 连接与延迟测试：仅扩展页面可调用，使用已保存的本机配置。 */
  'engine/test': {
    request: { engine: EngineId };
    response: EngineTestResult;
  };
  /** 扩展页面请求 Background 代理获取在线 PDF（仅 http/https，校验 PDF 魔数）。 */
  'pdf/fetch': {
    request: { url: string };
    response: { base64: string; fileName: string; size: number; contentType: string };
  };
  /** Content Script 请求后台代理抓取 YouTube timedtext（仅允许 youtube.com 的 /api/timedtext）。 */
  'youtube/timedtext': {
    request: { url: string };
    response: { text: string; contentType: string };
  };
  /** 图片翻译：Background 拉取图片 → Vision 或本地 OCR+三引擎翻译 → 返回无污染 data URL 与文字块。 */
  'image/translate': {
    request: {
      requestId: string;
      imageUrl?: string;
      imageDataUrl?: string;
      mangaMode: boolean;
    };
    response: ImageTranslateResult;
  };
  'image/cancel': {
    request: { requestId: string };
    response: { cancelled: boolean };
  };
}

/** Popup → 当前标签页 Content Script 的点对点消息协议表。 */
export interface TabMessageMap {
  'youtube/get-snapshot': { request: null; response: YoutubeSubtitleSnapshot | null };
  /** Background 右键菜单点击 → 当前标签页 Content Script 按图片 src 定位并触发翻译。 */
  'image/translate-src': { request: { srcUrl: string }; response: { handled: boolean } };
  /** Popup 读取当前页面翻译会话状态（仅当前页面内存，不记录站点）。 */
  'translation/get-page-state': { request: null; response: PageTranslationState };
  /** Popup 手动开启/恢复当前页面的网页翻译。 */
  'translation/set-page-enabled': {
    request: { enabled: boolean };
    response: PageTranslationState;
  };
  /** 网页空白处右键菜单「翻译此页面 / 恢复原文」触发。 */
  'translation/toggle-page': { request: null; response: PageTranslationState };
  /** Popup 的「翻译本页图片」按钮：批量加入当前页大尺寸图片。 */
  'image/translate-page': { request: null; response: { count: number } };
}

export type TabMessageType = keyof TabMessageMap;

export interface TabRequestEnvelope<K extends TabMessageType = TabMessageType> {
  channel: 'tab-request';
  type: K;
  payload: TabMessageMap[K]['request'];
}

export type TabRequest = {
  [K in TabMessageType]: TabRequestEnvelope<K>;
}[TabMessageType];

export type TabResponsePayload<K extends TabMessageType> = TabMessageMap[K]['response'];

export function isTabRequest(value: unknown): value is TabRequest {
  return (
    isRecord(value) &&
    value.channel === 'tab-request' &&
    typeof value.type === 'string'
  );
}

export type MessageType = keyof MessageMap;

export interface RequestEnvelope<K extends MessageType = MessageType> {
  channel: 'request';
  type: K;
  payload: MessageMap[K]['request'];
}

export type RuntimeRequest = {
  [K in MessageType]: RequestEnvelope<K>;
}[MessageType];

export type ResponsePayload<K extends MessageType> = MessageMap[K]['response'];
export type RequestPayload<K extends MessageType> = MessageMap[K]['request'];

/** Background → 扩展页面 / Content Script 的单向事件。 */
export interface EventMap {
  'settings/changed': PublicSettings;
}

export type EventType = keyof EventMap;
export type EventPayload<K extends EventType = EventType> = EventMap[K];

export interface EventEnvelope<K extends EventType = EventType> {
  channel: 'event';
  type: K;
  payload: EventPayload<K>;
}

export type RuntimeEvent = {
  [K in EventType]: EventEnvelope<K>;
}[EventType];

export type MessageErrorCode =
  | 'UNKNOWN'
  | 'NO_RESPONSE'
  | 'FORBIDDEN'
  | 'INVALID_PAYLOAD'
  | 'UNKNOWN_MESSAGE'
  | 'STORAGE_ERROR'
  | 'NOT_IMPLEMENTED'
  | 'TRANSLATION_FAILED'
  | 'YOUTUBE_FAILED'
  | 'IMAGE_FAILED'
  | 'CANCELLED';

export interface MessageErrorPayload {
  code: MessageErrorCode;
  message: string;
}

export type MessageResponse<T> =
  | { ok: true; data: T }
  | { ok: false; error: MessageErrorPayload };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isRuntimeRequest(value: unknown): value is RuntimeRequest {
  return (
    isRecord(value) &&
    value.channel === 'request' &&
    typeof value.type === 'string'
  );
}

export function isRuntimeEvent(value: unknown): value is RuntimeEvent {
  return (
    isRecord(value) && value.channel === 'event' && typeof value.type === 'string'
  );
}

export function isMessageResponse(value: unknown): value is MessageResponse<unknown> {
  if (!isRecord(value) || typeof value.ok !== 'boolean') return false;
  if (value.ok) return 'data' in value;
  return (
    isRecord(value.error) &&
    typeof value.error.code === 'string' &&
    typeof value.error.message === 'string'
  );
}
