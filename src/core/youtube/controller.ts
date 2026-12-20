import type { PublicSettings, PublicSettingsPatch } from '@/src/types';
import type { YoutubeSubtitleSnapshot } from '@/src/types/youtube';
import { downloadTextFile } from '@/src/utils/download';
import {
  createContentMessage,
  isMainToContentMessage,
  postBridgeMessage,
} from './bridge';
import { YouTubeControls } from './controls';
import { buildSubtitleExport } from './export';
import type { SubtitleExportSelection } from './export-choices';
import { NativeCaptionHider } from './native-captions';
import { SubtitleOverlay, type SubtitleLayerStyle } from './overlay';
import { findYouTubePlayer } from './player-dom';
import { SubtitleSession } from './subtitle-session';
import { readVideoIdFromUrl } from './url';

export interface YouTubeSubtitleControllerOptions {
  updateSettings: (patch: PublicSettingsPatch) => Promise<boolean>;
}

const NAVIGATION_EVENTS = [
  'yt-navigate-finish',
  'yt-page-data-updated',
  'yt-player-updated',
  'popstate',
  'hashchange',
];
const ROUTE_TIMEOUT_MS = 8000;
const POLL_INTERVAL_MS = 700;

/**
 * YouTube 页面控制器（Content Script 隔离世界）：
 * 管理 SPA 路由、player-state/timedtext 桥接消息、Shadow DOM 字幕层/控制栏挂载与设置同步。
 * 字幕数据、轨道、断句翻译与时间轴都在 SubtitleSession 中；导出是纯函数。
 */
export class YouTubeSubtitleController {
  private settings: PublicSettings | null = null;
  private routeVideoId = '';
  private routeTimer: number | null = null;
  private pollTimer: number | null = null;
  private displayMounted = false;
  private readonly session = new SubtitleSession();
  private readonly overlay: SubtitleOverlay;
  private readonly controls: YouTubeControls;
  private readonly hider = new NativeCaptionHider();

  constructor(private readonly options: YouTubeSubtitleControllerOptions) {
    this.overlay = new SubtitleOverlay((percent) => {
      void this.options.updateSettings({ youtube: { offsetPercent: percent } });
    });
    this.controls = new YouTubeControls({
      toggleEnabled: (next) => {
        void this.options.updateSettings({ youtube: { bilingualSubtitles: next } });
      },
      selectTrack: (trackId) => this.session.selectTrack(trackId),
      download: (selection) => this.download(selection),
      retry: () => this.session.retry(),
    });
    this.session.subscribe((snapshot) => this.onSessionChange(snapshot));
  }

  start(): void {
    window.addEventListener('message', this.onWindowMessage);
    for (const name of NAVIGATION_EVENTS) window.addEventListener(name, this.onNavigate);
    this.pollTimer = window.setInterval(() => this.syncDom(false), POLL_INTERVAL_MS);
    this.syncDom(true);
  }

  dispose(): void {
    window.removeEventListener('message', this.onWindowMessage);
    for (const name of NAVIGATION_EVENTS) window.removeEventListener(name, this.onNavigate);
    if (this.pollTimer !== null) window.clearInterval(this.pollTimer);
    this.pollTimer = null;
    this.clearRouteTimer();
    if (this.routeVideoId) postBridgeMessage(createContentMessage('release-captions'));
    this.session.dispose();
    this.overlay.dispose();
    this.hider.dispose();
    this.controls.dispose();
    this.routeVideoId = '';
    this.displayMounted = false;
  }

  setSettings(next: PublicSettings | null): void {
    if (!next) return;
    this.settings = next;
    this.applyStyle();
    this.session.applySettings(next);
    this.syncUi();
  }

  getSnapshot(): YoutubeSubtitleSnapshot {
    return this.session.getSnapshot();
  }

  subscribe(listener: (snapshot: YoutubeSubtitleSnapshot) => void): () => void {
    return this.session.subscribe(listener);
  }

  private layerStyle(settings: PublicSettings): SubtitleLayerStyle {
    return {
      subtitleOrder: settings.youtube.subtitleOrder,
      fontSize: settings.youtube.fontSize,
      originalColor: settings.youtube.originalColor,
      translationColor: settings.youtube.translationColor,
      backgroundOpacity: settings.youtube.backgroundOpacity,
      offsetPercent: settings.youtube.offsetPercent,
    };
  }

  private applyStyle(): void {
    if (this.settings) this.overlay.applyStyle(this.layerStyle(this.settings));
  }

  private onSessionChange(snapshot: YoutubeSubtitleSnapshot): void {
    this.syncUi();
    this.overlay.setCues(snapshot.cues);
    this.controls.update(snapshot, this.settings);
  }

  private clearRouteTimer(): void {
    if (this.routeTimer !== null) window.clearTimeout(this.routeTimer);
    this.routeTimer = null;
  }

  private beginRoute(videoId: string): void {
    this.clearRouteTimer();
    this.routeVideoId = videoId;
    if (this.displayMounted) {
      postBridgeMessage(createContentMessage('release-captions'));
      this.overlay.unmount();
      this.hider.stop();
      this.displayMounted = false;
    }
    this.session.resetRoute(videoId, this.settings?.youtube.bilingualSubtitles ?? false);
    postBridgeMessage(createContentMessage('request-state'));
    this.routeTimer = window.setTimeout(() => {
      if (this.routeVideoId === videoId) this.session.markRouteTimeout(videoId);
    }, ROUTE_TIMEOUT_MS);
  }

  private deactivateRoute(): void {
    this.clearRouteTimer();
    postBridgeMessage(createContentMessage('release-captions'));
    this.overlay.unmount();
    this.hider.stop();
    this.controls.unmount();
    this.displayMounted = false;
    this.routeVideoId = '';
    this.session.deactivate(this.settings?.youtube.bilingualSubtitles ?? false);
  }

  private syncDom(force: boolean): void {
    const routeId = readVideoIdFromUrl(window.location.href);
    if (!routeId) {
      if (this.routeVideoId) this.deactivateRoute();
      return;
    }
    if (routeId !== this.routeVideoId) {
      this.beginRoute(routeId);
    } else if (force) {
      postBridgeMessage(createContentMessage('request-state'));
    }
    this.syncUi();
  }

  private syncUi(): void {
    const settings = this.settings;
    if (!settings || !this.routeVideoId) return;
    const player = findYouTubePlayer();
    if (!player) return;
    this.controls.mount(player);
    if (this.session.isDisplayActive && settings.youtube.bilingualSubtitles) {
      this.overlay.mount(player, this.layerStyle(settings));
      this.hider.start(player);
      this.displayMounted = true;
      return;
    }
    if (this.displayMounted) {
      postBridgeMessage(createContentMessage('release-captions'));
      this.overlay.unmount();
      this.hider.stop();
      this.displayMounted = false;
    }
  }

  private download(selection: SubtitleExportSelection): void {
    const settings = this.settings;
    const snapshot = this.session.getSnapshot();
    if (!settings || !snapshot.languageCode || snapshot.cues.length === 0) return;
    const output = buildSubtitleExport(
      {
        title: snapshot.title,
        targetLanguageCode: settings.translation.targetLang,
        sourceLanguageCode: snapshot.languageCode,
        cues: snapshot.cues,
      },
      {
        ...selection,
        style: {
          originalColor: settings.youtube.originalColor,
          translationColor: settings.youtube.translationColor,
          fontSize: settings.youtube.fontSize,
        },
      },
    );
    if (!output.content) return;
    downloadTextFile(output.filename, output.content, output.mimeType);
  }

  private readonly onWindowMessage = (event: MessageEvent): void => {
    if (event.source !== window || event.origin !== window.location.origin) return;
    if (!isMainToContentMessage(event.data)) return;
    const message = event.data;
    switch (message.kind) {
      case 'player-state':
        this.session.applyPlayerState(message.payload);
        break;
      case 'timedtext':
        this.session.handleTimedtext(message.payload);
        break;
      case 'command-result':
        this.session.handleCommandResult(message.payload);
        break;
    }
  };

  private readonly onNavigate = (): void => {
    this.syncDom(true);
  };
}
