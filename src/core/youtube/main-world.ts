import { isRecord } from '@/src/types/messages';
import type { SubtitleTrackKind } from '@/src/types/youtube';
import {
  createMainMessage,
  isContentToMainMessage,
  postBridgeMessage,
} from './bridge';
import { installYouTubeNetworkHooks } from './main-hooks';
import { parseTimedtextQuery } from './timedtext';
import { parsePlayerSnapshot, type PlayerSnapshot } from './tracks';
import { readVideoIdFromUrl } from './url';

interface PlayerElement extends HTMLElement {
  getPlayerResponse?: () => unknown;
  getVideoData?: () => { title?: string } | null;
  setOption?: (module: string, option: string, value?: unknown) => void;
}

interface YtWindow extends Window {
  ytInitialPlayerResponse?: unknown;
  ytplayer?: { config?: { args?: { player_response?: unknown } } };
  __myImmersiveYoutubeBridge?: boolean;
}

let lastSignature = '';
let captionsEnabledByBridge = false;

function getPlayer(): PlayerElement | null {
  const candidates: (Element | null)[] = [
    document.getElementById('movie_player'),
    document.querySelector('#shorts-player .html5-video-player'),
    document.querySelector('#shorts-player'),
    document.querySelector('.html5-video-player'),
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const player = candidate as PlayerElement;
    if (typeof player.getPlayerResponse === 'function' || typeof player.setOption === 'function') {
      return player;
    }
  }
  return document.querySelector<PlayerElement>('.html5-video-player');
}

function readWindowPlayerResponse(): unknown {
  const ytWindow = window as YtWindow;
  if (isRecord(ytWindow.ytInitialPlayerResponse)) return ytWindow.ytInitialPlayerResponse;
  const raw = ytWindow.ytplayer?.config?.args?.player_response;
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      return isRecord(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function readCurrentSnapshot(): PlayerSnapshot | null {
  const player = getPlayer();
  let response: unknown = null;
  if (player?.getPlayerResponse) {
    try {
      response = player.getPlayerResponse();
    } catch {
      response = null;
    }
  }
  if (!isRecord(response)) response = readWindowPlayerResponse();
  const parsed = parsePlayerSnapshot(response);
  if (!parsed) return null;
  const urlVideoId = readVideoIdFromUrl(window.location.href);
  if (!urlVideoId || parsed.videoId !== urlVideoId) return null;
  let title = parsed.title;
  if (!title && player?.getVideoData) {
    try {
      title = player.getVideoData()?.title?.trim() ?? '';
    } catch {
      title = '';
    }
  }
  if (!title) title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
  return {
    videoId: parsed.videoId,
    title: title.slice(0, 300),
    tracks: parsed.tracks,
  };
}

function publishSnapshot(snapshot: PlayerSnapshot, force = false): void {
  const signature = `${snapshot.videoId}\n${snapshot.title}\n${snapshot.tracks
    .map((track) => `${track.id}|${track.languageCode}|${track.kind}|${track.name}`)
    .join('\n')}`;
  if (!force && signature === lastSignature) return;
  lastSignature = signature;
  postBridgeMessage(createMainMessage('player-state', snapshot));
}

function refresh(force = false): void {
  const snapshot = readCurrentSnapshot();
  if (snapshot) publishSnapshot(snapshot, force);
}

function postCommandResult(requestId: string, ok: boolean, error?: string): void {
  postBridgeMessage(
    createMainMessage('command-result', {
      requestId,
      ok,
      ...(error ? { error } : {}),
    }),
  );
}

/** 让页面自身的播放器切换到指定语言字幕，并开启原生 CC 以便它请求 timedtext。 */
function loadTrack(
  requestId: string,
  payload: { languageCode: string; kind: SubtitleTrackKind },
): void {
  const player = getPlayer();
  if (!player?.setOption) {
    postCommandResult(requestId, false, '当前页面未找到 YouTube 播放器字幕接口');
    return;
  }
  const button = document.querySelector<HTMLElement>('.ytp-subtitles-button');
  const wasPressed = button?.getAttribute('aria-pressed') === 'true';
  try {
    player.setOption(
      'captions',
      'track',
      payload.kind === 'asr'
        ? { languageCode: payload.languageCode, kind: 'asr' }
        : { languageCode: payload.languageCode },
    );
    if (!wasPressed) captionsEnabledByBridge = true;
    postCommandResult(requestId, true);
  } catch (error) {
    const reason = error instanceof Error ? error.message : '未知错误';
    postCommandResult(requestId, false, `切换 YouTube 字幕轨道失败：${reason}`);
  }
  refresh(false);
}

/** 停止双语字幕时，如果原生 CC 是桥接开启的，就恢复为关闭。 */
function releaseCaptions(): void {
  if (!captionsEnabledByBridge) return;
  const button = document.querySelector<HTMLElement>('.ytp-subtitles-button');
  if (button?.getAttribute('aria-pressed') === 'true') button.click();
  captionsEnabledByBridge = false;
}

function handleCaptured(url: string, text: string): void {
  const query = parseTimedtextQuery(url, window.location.href);
  if (query) {
    if (text.trim()) {
      postBridgeMessage(
        createMainMessage('timedtext', {
          videoId: query.videoId,
          languageCode: query.languageCode,
          kind: query.kind,
          text,
        }),
      );
    }
    return;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return;
  }
  const snapshot = parsePlayerSnapshot(parsed);
  if (snapshot) publishSnapshot(snapshot);
}

function handleContentMessage(event: MessageEvent): void {
  if (event.source !== window || event.origin !== window.location.origin) return;
  if (!isContentToMainMessage(event.data)) return;
  const message = event.data;
  switch (message.kind) {
    case 'request-state':
      refresh(true);
      break;
    case 'load-track':
      loadTrack(message.requestId, message.payload);
      break;
    case 'release-captions':
      releaseCaptions();
      break;
  }
}

/** MAIN world 入口：读取播放器数据、旁路捕获 timedtext、响应隔离世界指令。 */
export function bootYouTubeMainWorld(): void {
  const ytWindow = window as YtWindow;
  if (ytWindow.__myImmersiveYoutubeBridge) return;
  ytWindow.__myImmersiveYoutubeBridge = true;
  installYouTubeNetworkHooks(handleCaptured);
  window.addEventListener('message', handleContentMessage);
  for (const eventName of ['yt-navigate-finish', 'yt-page-data-updated', 'yt-player-updated']) {
    window.addEventListener(eventName, () => refresh(true));
  }
  window.addEventListener('pageshow', () => refresh(true));
  window.setInterval(() => refresh(false), 1000);
  refresh(true);
}
