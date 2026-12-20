import type { PublicSettings } from '@/src/types';
import { chooseTrack, normalizeLanguageBase, toTrackSummaries } from './tracks';
import { SubtitleSessionBase } from './subtitle-session-base';
import { sameRawTracks } from './subtitle-session-utils';
import { SubtitleTranslationRunner } from './translator';
import type { PlayerSnapshot } from './tracks';

/**
 * 单个 YouTube 视频的字幕会话：设置同步、轨道自动选择与 25 句批翻译调度。
 * 轨道内容加载、断句与时间轴回填在 SubtitleSessionBase；渲染/网络/导出均在外部模块。
 */
export class SubtitleSession extends SubtitleSessionBase {
  private readonly translator = new SubtitleTranslationRunner();

  override dispose(): void {
    this.translator.cancel();
    super.dispose();
  }

  protected override cancelTranslation(): void {
    this.translator.cancel();
  }

  applySettings(next: PublicSettings | null): void {
    if (!next) return;
    const previous = this.settings;
    this.settings = next;
    this.state.enabled = next.youtube.bilingualSubtitles;
    if (!previous) {
      this.ensureSubtitleLoad();
      this.emit();
      return;
    }
    if (previous.youtube.bilingualSubtitles !== next.youtube.bilingualSubtitles) {
      this.handleEnabledChange(next.youtube.bilingualSubtitles);
    }
    if (
      previous.translation.sourceLang !== next.translation.sourceLang &&
      !this.userPickedTrack
    ) {
      this.applyAutoTrackChoice();
    }
    const retranslate =
      previous.translation.engine !== next.translation.engine ||
      previous.translation.targetLang !== next.translation.targetLang;
    if (retranslate && this.rawCues.length > 0 && next.youtube.bilingualSubtitles) {
      this.restartTranslation();
    }
    this.ensureSubtitleLoad();
    this.emit();
  }

  applyPlayerState(snapshot: PlayerSnapshot): void {
    if (snapshot.videoId !== this.routeVideoId) return;
    if (this.playerStateApplied && sameRawTracks(this.rawTracks, snapshot.tracks)) {
      if (snapshot.title && snapshot.title !== this.state.title) {
        this.state.title = snapshot.title;
        this.emit();
      }
      return;
    }
    this.playerStateApplied = true;
    this.rawTracks = snapshot.tracks;
    this.state.title = snapshot.title || this.state.title;
    this.state.tracks = toTrackSummaries(snapshot.tracks);
    if (snapshot.tracks.length === 0) {
      this.clearForEmptyTracks();
      return;
    }
    const settings = this.settings;
    let picked = this.userPickedTrack;
    let track = picked
      ? snapshot.tracks.find((item) => item.id === this.state.selectedTrackId) ?? null
      : null;
    if (!track) {
      picked = false;
      track = chooseTrack(snapshot.tracks, {
        sourceLang: settings?.translation.sourceLang ?? 'auto',
        targetLang: settings?.translation.targetLang ?? 'zh-CN',
      });
    }
    if (!track) return;
    this.state.error = null;
    this.userPickedTrack = picked;
    const enabled = settings?.youtube.bilingualSubtitles ?? false;
    if (enabled && (this.loadedTrackId !== track.id || this.rawCues.length === 0)) {
      this.loadTrack(track, picked);
      return;
    }
    this.state.selectedTrackId = track.id;
    this.state.languageCode = track.languageCode;
    this.state.trackKind = track.kind;
    if (!enabled) {
      this.loadedTrackId = null;
      this.state.status = 'idle';
    }
    this.emit();
  }

  selectTrack(trackId: string): void {
    const track = this.rawTracks.find((item) => item.id === trackId);
    if (!track) return;
    if (
      trackId === this.state.selectedTrackId &&
      this.state.status !== 'error' &&
      this.state.status !== 'idle'
    ) {
      return;
    }
    this.loadTrack(track, true);
  }

  retry(): void {
    if (!this.settings?.youtube.bilingualSubtitles) return;
    if (this.rawCues.length > 0) {
      this.restartTranslation();
      return;
    }
    const track = this.currentTrack();
    if (track) this.loadTrack(track, this.userPickedTrack);
  }

  private handleEnabledChange(enabled: boolean): void {
    if (!enabled) {
      this.translator.cancel();
      this.layoutGeneration += 1;
      this.cueLoader.cancel();
      this.clearDisplayData();
      this.state.status = 'idle';
      this.state.error = null;
      this.displayActive = false;
      this.emit();
    }
  }

  private ensureSubtitleLoad(): void {
    const settings = this.settings;
    if (!settings?.youtube.bilingualSubtitles || !this.routeVideoId) return;
    if (this.state.tracks.length === 0 || this.state.status !== 'idle') return;
    const track =
      (this.state.selectedTrackId
        ? this.rawTracks.find((item) => item.id === this.state.selectedTrackId)
        : null) ??
      chooseTrack(this.rawTracks, {
        sourceLang: settings.translation.sourceLang,
        targetLang: settings.translation.targetLang,
      });
    if (track) this.loadTrack(track, this.userPickedTrack);
  }

  private applyAutoTrackChoice(): void {
    const settings = this.settings;
    if (!settings || this.rawTracks.length === 0) return;
    const next = chooseTrack(this.rawTracks, {
      sourceLang: settings.translation.sourceLang,
      targetLang: settings.translation.targetLang,
    });
    if (!next || next.id === this.state.selectedTrackId) return;
    this.loadTrack(next, false);
  }

  protected override startTranslationRun(): void {
    const settings = this.settings;
    const track = this.currentTrack();
    if (!settings || !track || this.sentences.length === 0) return;
    const layoutGeneration = this.layoutGeneration;
    this.translator.start(
      {
        prefix: `yt-${this.routeVideoId}-${layoutGeneration}`,
        sentences: this.sentences,
        from: track.languageCode,
        to: settings.translation.targetLang,
        title: this.state.title,
      },
      {
        isCurrent: () =>
          layoutGeneration === this.layoutGeneration &&
          Boolean(this.settings?.youtube.bilingualSubtitles) &&
          this.rawCues.length > 0,
        onBatch: (updates) => {
          for (const update of updates) {
            this.sentenceTranslations[update.index] = update.translation;
          }
          this.rebuildTimeline();
          this.emit();
        },
        onComplete: () => {
          if (layoutGeneration !== this.layoutGeneration) return;
          this.state.status = 'translated';
          this.state.error = null;
          this.emit();
        },
        onError: (message) => {
          if (layoutGeneration !== this.layoutGeneration) return;
          this.state.status = 'error';
          this.state.error = message;
          this.emit();
        },
      },
    );
  }

  private restartTranslation(): void {
    const settings = this.settings;
    const track = this.currentTrack();
    if (!settings || !track || this.rawCues.length === 0) return;
    if (!settings.youtube.bilingualSubtitles) return;
    this.translator.cancel();
    this.layoutGeneration += 1;
    this.state.error = null;
    const sameLanguage =
      normalizeLanguageBase(track.languageCode) ===
      normalizeLanguageBase(settings.translation.targetLang);
    if (sameLanguage) {
      this.sentenceTranslations = this.sentences.map((sentence) => sentence.text);
      this.state.status = 'translated';
      this.rebuildTimeline();
      this.emit();
      return;
    }
    this.sentenceTranslations = new Array<string | undefined>(this.sentences.length).fill(undefined);
    this.state.status = 'translating';
    this.rebuildTimeline();
    this.emit();
    this.startTranslationRun();
  }
}
