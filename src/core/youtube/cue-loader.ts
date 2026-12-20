import type { SubtitleRawCue, SubtitleRawTrack } from '@/src/types/youtube';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import {
  createContentMessage,
  postBridgeMessage,
  type CommandResultPayload,
  type TimedtextBridgePayload,
} from './bridge';
import { normalizeLanguageBase } from './tracks';
import { parseTimedtext } from './timedtext';

const LOAD_TIMEOUT_MS = 7000;

export interface CueLoaderCallbacks {
  onResolved: (cues: SubtitleRawCue[], track: SubtitleRawTrack) => void;
  onFailed: (message: string, track: SubtitleRawTrack) => void;
}

interface PendingLoad {
  seq: number;
  track: SubtitleRawTrack;
  videoId: string;
  requestId: string;
  timer: number;
  backgroundDone: boolean;
  commandError: string | null;
  callbacks: CueLoaderCallbacks;
}

/**
 * 字幕内容加载器：并行尝试两条受控路径——
 * 1) Background 按白名单代理 timedtext（部分环境可用）；
 * 2) 让页面自身播放器切换轨道并加载 CC，MAIN world 旁路捕获带 PO Token 的响应。
 * 谁先返回可解析的非空 cue 就用谁；7 秒都失败则给出可读错误。
 */
export class CueLoader {
  private pending: PendingLoad | null = null;
  private seq = 0;

  start(track: SubtitleRawTrack, videoId: string, callbacks: CueLoaderCallbacks): void {
    this.cancel();
    const seq = ++this.seq;
    const requestId = `yt-load-${seq}-${Date.now().toString(36)}`;
    const pending: PendingLoad = {
      seq,
      track,
      videoId,
      requestId,
      timer: 0,
      backgroundDone: false,
      commandError: null,
      callbacks,
    };
    this.pending = pending;
    postBridgeMessage(
      createContentMessage('load-track', {
        requestId,
        payload: { languageCode: track.languageCode, kind: track.kind },
      }),
    );
    void sendRuntimeMessage('youtube/timedtext', { url: track.baseUrl }).then(
      (response) => this.onBackground(seq, response.text),
      () => this.onBackground(seq, ''),
    );
    pending.timer = window.setTimeout(() => {
      const current = this.pending;
      if (!current || current.seq !== seq) return;
      current.callbacks.onFailed(
        current.commandError ?? '未能获取字幕内容，请切换字幕轨道或稍后重试',
        current.track,
      );
      this.pending = null;
    }, LOAD_TIMEOUT_MS);
  }

  handleTimedtext(payload: TimedtextBridgePayload): void {
    const pending = this.pending;
    if (!pending) return;
    if (payload.videoId !== pending.videoId) return;
    if (normalizeLanguageBase(payload.languageCode) !== normalizeLanguageBase(pending.track.languageCode)) {
      return;
    }
    const cues = parseTimedtext(payload.text);
    if (cues.length > 0) this.resolve(cues);
  }

  handleCommandResult(payload: CommandResultPayload): void {
    const pending = this.pending;
    if (!pending || payload.requestId !== pending.requestId) return;
    if (payload.ok) return;
    pending.commandError = payload.error || '切换 YouTube 字幕轨道失败';
    if (pending.backgroundDone) this.failCommand(pending);
  }

  cancel(): void {
    if (this.pending) window.clearTimeout(this.pending.timer);
    this.pending = null;
  }

  dispose(): void {
    this.cancel();
  }

  private onBackground(seq: number, text: string): void {
    const pending = this.pending;
    if (!pending || pending.seq !== seq) return;
    const cues = parseTimedtext(text);
    if (cues.length > 0) {
      this.resolve(cues);
      return;
    }
    pending.backgroundDone = true;
    if (pending.commandError) this.failCommand(pending);
  }

  private resolve(cues: SubtitleRawCue[]): void {
    const pending = this.pending;
    if (!pending) return;
    window.clearTimeout(pending.timer);
    this.pending = null;
    pending.callbacks.onResolved(cues, pending.track);
  }

  private failCommand(pending: PendingLoad): void {
    if (this.pending !== pending) return;
    window.clearTimeout(pending.timer);
    this.pending = null;
    pending.callbacks.onFailed(
      pending.commandError ?? '切换 YouTube 字幕轨道失败',
      pending.track,
    );
  }
}
