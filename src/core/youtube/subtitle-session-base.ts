import type { PublicSettings } from '@/src/types';
import type {
  SubtitleRawCue,
  SubtitleRawTrack,
  YoutubeSubtitleSnapshot,
} from '@/src/types/youtube';
import type { CommandResultPayload, TimedtextBridgePayload } from './bridge';
import { CueLoader } from './cue-loader';
import { segmentCues, type SubtitleSentence } from './segmenter';
import { normalizeLanguageBase } from './tracks';
import { createEmptyState } from './subtitle-session-utils';
import { buildDisplayCues, buildSameLanguageDisplay } from './timeline';

/**
 * 字幕会话的加载/时间轴基类（与 DOM 渲染、翻译调度解耦）：
 * 保存轨道与 cue、判断空轨道、加载本地 cue 并回填整句译文时间轴。
 * 翻译运行由子类 SubtitleSession 提供，便于把设置/翻译逻辑拆成独立文件。
 */
export abstract class SubtitleSessionBase {
  protected settings: PublicSettings | null = null;
  protected state = createEmptyState();
  protected rawTracks: SubtitleRawTrack[] = [];
  protected rawCues: SubtitleRawCue[] = [];
  protected sentences: SubtitleSentence[] = [];
  protected sentenceTranslations: (string | undefined)[] = [];
  protected routeVideoId = '';
  protected loadedTrackId: string | null = null;
  protected userPickedTrack = false;
  protected playerStateApplied = false;
  protected layoutGeneration = 0;
  protected displayActive = false;
  protected readonly listeners = new Set<(snapshot: YoutubeSubtitleSnapshot) => void>();
  protected readonly cueLoader = new CueLoader();

  protected abstract startTranslationRun(): void;

  /** 子类取消在途翻译；基类在重置路由/换轨道/空轨道时调用。 */
  protected cancelTranslation(): void {}

  get videoId(): string {
    return this.routeVideoId;
  }

  get hasPlayerState(): boolean {
    return this.playerStateApplied;
  }

  get isDisplayActive(): boolean {
    return this.displayActive;
  }

  getSnapshot(): YoutubeSubtitleSnapshot {
    return {
      ...this.state,
      tracks: this.state.tracks.map((track) => ({ ...track })),
      cues: this.state.cues.map((cue) => ({ ...cue })),
    };
  }

  subscribe(listener: (snapshot: YoutubeSubtitleSnapshot) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.cueLoader.dispose();
    this.listeners.clear();
  }

  resetRoute(videoId: string, enabled: boolean): void {
    this.cueLoader.cancel();
    this.cancelTranslation();
    this.layoutGeneration += 1;
    this.routeVideoId = videoId;
    this.rawTracks = [];
    this.rawCues = [];
    this.sentences = [];
    this.sentenceTranslations = [];
    this.loadedTrackId = null;
    this.userPickedTrack = false;
    this.playerStateApplied = false;
    this.displayActive = false;
    this.state = createEmptyState();
    this.state.videoId = videoId;
    this.state.enabled = enabled;
    this.state.status = 'loading';
    this.emit();
  }

  deactivate(enabled: boolean): void {
    this.cueLoader.cancel();
    this.cancelTranslation();
    this.layoutGeneration += 1;
    this.routeVideoId = '';
    this.rawTracks = [];
    this.rawCues = [];
    this.sentences = [];
    this.sentenceTranslations = [];
    this.loadedTrackId = null;
    this.userPickedTrack = false;
    this.playerStateApplied = false;
    this.displayActive = false;
    this.state = createEmptyState();
    this.state.enabled = enabled;
    this.emit();
  }

  markRouteTimeout(videoId: string): void {
    if (this.routeVideoId !== videoId || this.playerStateApplied) return;
    this.state.status = 'error';
    this.state.error = '未检测到可用的 YouTube 视频信息，请刷新页面或稍后重试';
    this.emit();
  }

  handleTimedtext(payload: TimedtextBridgePayload): void {
    this.cueLoader.handleTimedtext(payload);
  }

  handleCommandResult(payload: CommandResultPayload): void {
    this.cueLoader.handleCommandResult(payload);
  }

  protected emit(): void {
    const snapshot = this.getSnapshot();
    for (const listener of [...this.listeners]) listener(snapshot);
  }

  protected currentTrack(): SubtitleRawTrack | null {
    return this.rawTracks.find((track) => track.id === this.state.selectedTrackId) ?? null;
  }

  protected clearDisplayData(): void {
    this.loadedTrackId = null;
    this.rawCues = [];
    this.sentences = [];
    this.sentenceTranslations = [];
    this.state.cues = [];
    this.state.sentenceCount = 0;
    this.state.translatedCount = 0;
  }

  protected clearForEmptyTracks(): void {
    this.cueLoader.cancel();
    this.cancelTranslation();
    this.layoutGeneration += 1;
    this.clearDisplayData();
    this.state.selectedTrackId = null;
    this.state.languageCode = null;
    this.state.trackKind = null;
    this.state.status = 'error';
    this.state.error = '该视频没有可用的字幕轨道';
    this.displayActive = false;
    this.emit();
  }

  protected loadTrack(track: SubtitleRawTrack, userPicked: boolean): void {
    this.userPickedTrack = userPicked;
    this.cueLoader.cancel();
    this.cancelTranslation();
    this.layoutGeneration += 1;
    this.clearDisplayData();
    this.state.selectedTrackId = track.id;
    this.state.languageCode = track.languageCode;
    this.state.trackKind = track.kind;
    this.state.error = null;
    const enabled = this.settings?.youtube.bilingualSubtitles ?? false;
    if (!enabled) {
      this.state.status = 'idle';
      this.displayActive = false;
      this.emit();
      return;
    }
    this.loadedTrackId = track.id;
    this.state.status = 'loading';
    this.displayActive = true;
    this.rebuildTimeline();
    this.emit();
    this.cueLoader.start(track, this.routeVideoId, {
      onResolved: (cues, resolvedTrack) => this.handleCuesResolved(cues, resolvedTrack),
      onFailed: (message, failedTrack) => this.handleCueLoadFailed(message, failedTrack),
    });
  }

  protected handleCuesResolved(cues: SubtitleRawCue[], track: SubtitleRawTrack): void {
    if (!this.settings?.youtube.bilingualSubtitles) return;
    if (this.state.selectedTrackId !== track.id) return;
    this.rawCues = cues;
    this.sentences = segmentCues(cues, track.kind);
    this.sentenceTranslations = new Array<string | undefined>(this.sentences.length).fill(undefined);
    this.state.error = null;
    const target = this.settings.translation.targetLang;
    if (normalizeLanguageBase(track.languageCode) === normalizeLanguageBase(target)) {
      this.sentenceTranslations = this.sentences.map((sentence) => sentence.text);
      this.state.cues = buildSameLanguageDisplay(cues);
      this.state.sentenceCount = this.sentences.length;
      this.state.translatedCount = this.sentences.length;
      this.state.status = 'translated';
      this.emit();
      return;
    }
    this.state.status = 'translating';
    this.rebuildTimeline();
    this.emit();
    this.startTranslationRun();
  }

  protected handleCueLoadFailed(message: string, track: SubtitleRawTrack): void {
    if (this.state.selectedTrackId !== track.id) return;
    this.state.status = 'error';
    this.state.error = message;
    this.displayActive = false;
    this.emit();
  }

  protected rebuildTimeline(): void {
    const track = this.currentTrack();
    const target = this.settings?.translation.targetLang ?? '';
    if (this.rawCues.length === 0) {
      this.state.cues = [];
      this.state.sentenceCount = this.sentences.length;
      this.state.translatedCount = 0;
      return;
    }
    const sameLanguage = Boolean(
      track && normalizeLanguageBase(track.languageCode) === normalizeLanguageBase(target),
    );
    if (sameLanguage) {
      this.state.cues = buildSameLanguageDisplay(this.rawCues);
      this.state.translatedCount = this.sentences.length;
    } else {
      this.state.cues = buildDisplayCues(this.rawCues, this.sentences, this.sentenceTranslations);
      this.state.translatedCount = this.sentences.filter(
        (sentence) => (this.sentenceTranslations[sentence.index] ?? '').trim() !== '',
      ).length;
    }
    this.state.sentenceCount = this.sentences.length;
  }
}
