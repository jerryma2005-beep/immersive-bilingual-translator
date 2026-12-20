import { isRecord } from '@/src/types/messages';
import type { SubtitleRawTrack, SubtitleTrackKind } from '@/src/types/youtube';
import type { PlayerSnapshot } from './tracks';

/**
 * MAIN world 与 Content Script 的 window.postMessage 协议。
 * 两个世界共享同一个 window，页面脚本理论上也能伪造消息：
 * 所有字段都做结构校验，正文只以 textContent 渲染，baseUrl 由后台再次做域名/路径白名单校验。
 */
export const BRIDGE_SOURCE = 'my-immersive-youtube-bridge';
export const BRIDGE_VERSION = 1;

export interface TimedtextBridgePayload {
  videoId: string;
  languageCode: string;
  kind: SubtitleTrackKind;
  text: string;
}

export interface CommandResultPayload {
  requestId: string;
  ok: boolean;
  error?: string;
}

export type MainToContentMessage =
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'main-to-content';
      kind: 'player-state';
      payload: PlayerSnapshot;
    }
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'main-to-content';
      kind: 'timedtext';
      payload: TimedtextBridgePayload;
    }
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'main-to-content';
      kind: 'command-result';
      payload: CommandResultPayload;
    };

export type ContentToMainMessage =
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'content-to-main';
      kind: 'request-state';
    }
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'content-to-main';
      kind: 'load-track';
      requestId: string;
      payload: { languageCode: string; kind: SubtitleTrackKind };
    }
  | {
      source: typeof BRIDGE_SOURCE;
      version: typeof BRIDGE_VERSION;
      direction: 'content-to-main';
      kind: 'release-captions';
    };

function isKind(value: unknown): value is SubtitleTrackKind {
  return value === 'manual' || value === 'asr';
}

function isRawTrack(value: unknown): value is SubtitleRawTrack {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.languageCode === 'string' &&
    typeof value.name === 'string' &&
    isKind(value.kind) &&
    typeof value.baseUrl === 'string'
  );
}

function isPlayerSnapshot(value: unknown): value is PlayerSnapshot {
  return (
    isRecord(value) &&
    typeof value.videoId === 'string' &&
    typeof value.title === 'string' &&
    Array.isArray(value.tracks) &&
    value.tracks.length <= 500 &&
    value.tracks.every(isRawTrack)
  );
}

function isTimedtextPayload(value: unknown): value is TimedtextBridgePayload {
  return (
    isRecord(value) &&
    typeof value.videoId === 'string' &&
    typeof value.languageCode === 'string' &&
    isKind(value.kind) &&
    typeof value.text === 'string'
  );
}

function isCommandResult(value: unknown): value is CommandResultPayload {
  return (
    isRecord(value) &&
    typeof value.requestId === 'string' &&
    typeof value.ok === 'boolean' &&
    (value.error === undefined || typeof value.error === 'string')
  );
}

export function isMainToContentMessage(value: unknown): value is MainToContentMessage {
  if (
    !isRecord(value) ||
    value.source !== BRIDGE_SOURCE ||
    value.direction !== 'main-to-content' ||
    value.version !== BRIDGE_VERSION ||
    typeof value.kind !== 'string'
  ) {
    return false;
  }
  switch (value.kind) {
    case 'player-state':
      return isPlayerSnapshot(value.payload);
    case 'timedtext':
      return isTimedtextPayload(value.payload);
    case 'command-result':
      return isCommandResult(value.payload);
    default:
      return false;
  }
}

export function isContentToMainMessage(value: unknown): value is ContentToMainMessage {
  if (
    !isRecord(value) ||
    value.source !== BRIDGE_SOURCE ||
    value.direction !== 'content-to-main' ||
    value.version !== BRIDGE_VERSION ||
    typeof value.kind !== 'string'
  ) {
    return false;
  }
  if (value.kind === 'request-state' || value.kind === 'release-captions') return true;
  if (value.kind !== 'load-track') return false;
  return (
    typeof value.requestId === 'string' &&
    isRecord(value.payload) &&
    typeof value.payload.languageCode === 'string' &&
    value.payload.languageCode.length <= 40 &&
    isKind(value.payload.kind)
  );
}

/** 向同一页面的另一个世界发送消息；targetOrigin 固定为当前源。 */
export function postBridgeMessage(message: MainToContentMessage | ContentToMainMessage): void {
  window.postMessage(message, window.location.origin);
}

export function createMainMessage<T extends MainToContentMessage['kind']>(
  kind: T,
  payload: Extract<MainToContentMessage, { kind: T }>['payload'],
): Extract<MainToContentMessage, { kind: T }> {
  return {
    source: BRIDGE_SOURCE,
    version: BRIDGE_VERSION,
    direction: 'main-to-content',
    kind,
    payload,
  } as Extract<MainToContentMessage, { kind: T }>;
}

export function createContentMessage<T extends ContentToMainMessage['kind']>(
  kind: T,
  extra?: Omit<Extract<ContentToMainMessage, { kind: T }>, 'source' | 'version' | 'direction' | 'kind'>,
): Extract<ContentToMainMessage, { kind: T }> {
  return {
    source: BRIDGE_SOURCE,
    version: BRIDGE_VERSION,
    direction: 'content-to-main',
    kind,
    ...(extra ?? {}),
  } as Extract<ContentToMainMessage, { kind: T }>;
}
