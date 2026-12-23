import { browser } from 'wxt/browser';
import type {
  EventEnvelope,
  EventPayload,
  EventType,
  MessageType,
  RequestEnvelope,
  RequestPayload,
  ResponsePayload,
  RuntimeRequest,
  TabMessageMap,
  TabMessageType,
  TabRequestEnvelope,
  TabResponsePayload,
} from '@/src/types/messages';
import {
  isMessageResponse,
  isRecord,
  isRuntimeEvent,
  isRuntimeRequest,
  isTabRequest,
} from '@/src/types/messages';
import type {
  OffscreenMessageMap,
  OffscreenMessageType,
  OffscreenResponse,
} from '@/src/types/image';
import { AppError, getErrorMessage } from './errors';

/**
 * 唯一的强类型前台 → Background 请求入口。
 * 所有调用都会收到 `{ ok, data | error }` 信封，失败时抛 AppError。
 */
export async function sendRuntimeMessage<K extends MessageType>(
  type: K,
  payload: RequestPayload<K>,
): Promise<ResponsePayload<K>> {
  const request: RequestEnvelope<K> = { channel: 'request', type, payload };
  let raw: unknown;
  try {
    raw = await browser.runtime.sendMessage(request);
  } catch (error) {
    throw new AppError(
      'NO_RESPONSE',
      `无法连接后台服务：${getErrorMessage(error)}`,
    );
  }
  if (!isMessageResponse(raw)) {
    throw new AppError('UNKNOWN', '后台返回了无法识别的响应');
  }
  if (!raw.ok) {
    throw new AppError(raw.error.code, raw.error.message);
  }
  return raw.data as ResponsePayload<K>;
}

/**
 * 唯一强类型的 Popup → 当前标签页 Content Script 请求入口。
 * 与运行时请求使用不同的 channel，避免被 Background 路由当作后台请求。
 */
export async function sendTabMessage<K extends TabMessageType>(
  tabId: number,
  type: K,
  payload: TabMessageMap[K]['request'],
): Promise<TabResponsePayload<K>> {
  const request: TabRequestEnvelope<K> = { channel: 'tab-request', type, payload };
  let raw: unknown;
  try {
    raw = await browser.tabs.sendMessage(tabId, request);
  } catch (error) {
    throw new AppError(
      'NO_RESPONSE',
      `无法连接当前标签页的内容脚本（请刷新页面后重试）：${getErrorMessage(error)}`,
    );
  }
  if (!isMessageResponse(raw)) {
    throw new AppError('UNKNOWN', '标签页返回了无法识别的响应');
  }
  if (!raw.ok) {
    throw new AppError(raw.error.code, raw.error.message);
  }
  return raw.data as TabResponsePayload<K>;
}

/** Content Script 专用：监听来自 Popup 的标签页请求，自动返回统一响应信封。 */
export function onTabRequest<K extends TabMessageType>(
  type: K,
  handler: (payload: TabRequestEnvelope<K>['payload']) => TabResponsePayload<K> | Promise<TabResponsePayload<K>>,
): () => void {
  const listener = (
    message: unknown,
    _sender: unknown,
    sendResponse: (response: unknown) => void,
  ): boolean | undefined => {
    if (!isTabRequest(message) || message.type !== type) return undefined;
    void Promise.resolve(handler(message.payload as TabRequestEnvelope<K>['payload'])).then(
      (data) => sendResponse({ ok: true, data }),
      (error: unknown) => sendResponse(toErrorEnvelope(error)),
    );
    return true;
  };
  browser.runtime.onMessage.addListener(
    listener as Parameters<typeof browser.runtime.onMessage.addListener>[0],
  );
  return () => {
    browser.runtime.onMessage.removeListener(
      listener as Parameters<typeof browser.runtime.onMessage.removeListener>[0],
    );
  };
}

/**
 * Background ↔ offscreen OCR 文档的内部类型化通道。
 * 与 runtime 请求/响应信封使用不同的 channel，Background 路由会忽略这类消息。
 */
export async function sendOffscreenMessage<K extends OffscreenMessageType>(
  type: K,
  payload: OffscreenMessageMap[K]['request'],
): Promise<OffscreenMessageMap[K]['response']> {
  const request = { channel: 'mit-offscreen', type, payload };
  let raw: unknown;
  try {
    raw = await browser.runtime.sendMessage(request);
  } catch (error) {
    throw new AppError('NO_RESPONSE', `无法连接本地 OCR 文档：${getErrorMessage(error)}`);
  }
  if (!isRecord(raw) || typeof raw.ok !== 'boolean') {
    throw new AppError('UNKNOWN', '本地 OCR 文档返回了无法识别的响应');
  }
  if (!raw.ok) {
    throw new AppError(
      'IMAGE_FAILED',
      typeof raw.error === 'string' && raw.error ? raw.error : '本地 OCR 识别失败',
    );
  }
  return raw.data as OffscreenMessageMap[K]['response'];
}

/** offscreen 文档专用：监听内部通道请求并返回统一信封。 */
export function onOffscreenRequest<K extends OffscreenMessageType>(
  type: K,
  handler: (payload: OffscreenMessageMap[K]['request']) => Promise<OffscreenMessageMap[K]['response']> | OffscreenMessageMap[K]['response'],
): () => void {
  const listener = (
    message: unknown,
    sender: { id?: string; url?: string; origin?: string },
    sendResponse: (response: unknown) => void,
  ): boolean | undefined => {
    if (
      !isRecord(message) ||
      message.channel !== 'mit-offscreen' ||
      message.type !== type
    ) {
      return undefined;
    }
    // 内部 OCR 通道只允许扩展自身上下文（Background/offscreen）调用，拒绝网页 Content Script。
    const senderUrl = sender.url ?? sender.origin ?? '';
    if (sender.id !== browser.runtime.id || !senderUrl.startsWith(browser.runtime.getURL(''))) {
      return undefined;
    }
    void Promise.resolve(handler(message.payload as OffscreenMessageMap[K]['request'])).then(
      (data): OffscreenResponse<unknown> => ({ ok: true, data }),
      (error: unknown): OffscreenResponse<unknown> => ({
        ok: false,
        error: getErrorMessage(error),
      }),
    ).then((response) => sendResponse(response));
    return true;
  };
  browser.runtime.onMessage.addListener(
    listener as Parameters<typeof browser.runtime.onMessage.addListener>[0],
  );
  return () => {
    browser.runtime.onMessage.removeListener(
      listener as Parameters<typeof browser.runtime.onMessage.removeListener>[0],
    );
  };
}

/** 监听 Background 发出的单向事件，返回取消监听函数。 */
export function onRuntimeEvent<K extends EventType>(
  type: K,
  handler: (payload: EventPayload<K>) => void,
): () => void {
  const listener = (message: unknown): void => {
    if (!isRuntimeEvent(message) || message.type !== type) return;
    handler(message.payload as EventPayload<K>);
  };
  browser.runtime.onMessage.addListener(listener);
  return () => browser.runtime.onMessage.removeListener(listener);
}

/** Background 专用：向所有可访问的标签页广播事件，单个标签失败不影响其他标签。 */
export async function broadcastRuntimeEvent<K extends EventType>(
  type: K,
  payload: EventPayload<K>,
): Promise<void> {
  const event: EventEnvelope<K> = { channel: 'event', type, payload };
  const tabs = await browser.tabs.query({});
  const deliveries = tabs.flatMap((tab) =>
    tab.id === undefined ? [] : [browser.tabs.sendMessage(tab.id, event)],
  );
  await Promise.allSettled(deliveries);
}

/** Background 路由用：类型收窄并校验请求信封。 */
export function parseRuntimeRequest(message: unknown): RuntimeRequest | null {
  return isRuntimeRequest(message) ? message : null;
}

/** Background 路由用：统一响应信封。 */
export function toErrorEnvelope(error: unknown) {
  return {
    ok: false as const,
    error: {
      code: error instanceof AppError ? error.code : ('UNKNOWN' as const),
      message: getErrorMessage(error),
    },
  };
}
