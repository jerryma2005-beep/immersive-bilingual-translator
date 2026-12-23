import { defineContentScript } from 'wxt/utils/define-content-script';
import { TranslationController } from '@/src/core/dom/TranslationController';
import { PageShortcutController } from '@/src/core/dom/PageShortcutController';
import { HoverTranslationController } from '@/src/core/dom/HoverTranslationController';
import { YouTubeSubtitleController } from '@/src/core/youtube/controller';
import { isYouTubeHost } from '@/src/core/youtube/url';
import { ImageTranslationController } from '@/src/core/image/controller';
import { subscribePublicSettings, usePublicSettingsStore } from '@/src/store/public-settings';
import { usePageSessionStore } from '@/src/store/page-session';
import type { PageTranslationState, PublicSettings } from '@/src/types';
import { onTabRequest } from '@/src/utils/messaging';

function pageState(controller: TranslationController): PageTranslationState {
  const progress = controller.snapshot();
  const session = usePageSessionStore.getState();
  return {
    enabled: session.enabled,
    fullPage: session.forceFullPage,
    completed: progress.completed,
    loading: progress.loading,
    failed: progress.failed,
    error: progress.error,
  };
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  async main(ctx) {
    const controller = new TranslationController();
    const shortcuts = new PageShortcutController();
    const hover = new HoverTranslationController(controller);
    shortcuts.attach();
    hover.attach();

    const webPage = location.protocol === 'http:' || location.protocol === 'https:';
    let youtube: YouTubeSubtitleController | null = null;
    let images: ImageTranslationController | null = null;
    let disposeYouTubeTab: (() => void) | null = null;
    let disposeImageTab: (() => void) | null = null;
    let disposeImagePage: (() => void) | null = null;

    if (isYouTubeHost(window.location.hostname)) {
      const youtubeController = new YouTubeSubtitleController({
        updateSettings: (patch) => usePublicSettingsStore.getState().update(patch),
      });
      youtube = youtubeController;
      youtubeController.start();
      disposeYouTubeTab = onTabRequest(
        'youtube/get-snapshot',
        () => youtube?.getSnapshot() ?? null,
      );
    }
    if (webPage) {
      const imageController = new ImageTranslationController();
      images = imageController;
      imageController.start();
      disposeImageTab = onTabRequest('image/translate-src', ({ srcUrl }) => ({
        handled: imageController.translateBySrc(srcUrl),
      }));
      disposeImagePage = onTabRequest('image/translate-page', () => ({
        count: imageController.translatePageImages(),
      }));
    }

    const applySettings = (settings: PublicSettings | null): void => {
      if (settings) controller.updateSettings(settings);
      youtube?.setSettings(settings);
      images?.setSettings(settings);
    };
    const syncSession = (): void => {
      const settings = usePublicSettingsStore.getState().settings;
      const session = usePageSessionStore.getState();
      controller.setFullPage(session.forceFullPage);
      if (settings) controller.setActive(session.enabled);
      controller.setPaused(session.paused);
    };

    let lastSettings = usePublicSettingsStore.getState().settings;
    let lastSession = usePageSessionStore.getState();
    applySettings(lastSettings);
    const unsubscribeSettings = usePublicSettingsStore.subscribe((state) => {
      if (state.settings === lastSettings) return;
      lastSettings = state.settings;
      applySettings(lastSettings);
      syncSession();
    });
    const unsubscribeSession = usePageSessionStore.subscribe((state) => {
      if (
        state.enabled === lastSession.enabled &&
        state.paused === lastSession.paused &&
        state.forceFullPage === lastSession.forceFullPage
      ) {
        return;
      }
      lastSession = state;
      syncSession();
    });
    // 设置广播订阅原先由 FloatingBall 的 effect 建立；移除悬浮球后必须在这里显式订阅。
    const unsubscribePublic = subscribePublicSettings();
    // 网页翻译默认关闭（page-session.enabled=false）；无需任何页面悬浮 UI，仅手动开启当前页面会话。
    void usePublicSettingsStore.getState().hydrate();

    const setPageEnabled = (enabled: boolean): PageTranslationState => {
      const session = usePageSessionStore.getState();
      session.setPaused(false);
      session.setEnabled(enabled);
      return pageState(controller);
    };
    const disposePageState = onTabRequest('translation/get-page-state', () =>
      pageState(controller),
    );
    const disposePageEnabled = onTabRequest('translation/set-page-enabled', ({ enabled }) =>
      setPageEnabled(enabled),
    );
    const disposePageToggle = onTabRequest('translation/toggle-page', () =>
      setPageEnabled(!usePageSessionStore.getState().enabled),
    );

    ctx.onInvalidated(() => {
      disposePageState();
      disposePageEnabled();
      disposePageToggle();
      disposeYouTubeTab?.();
      disposeImageTab?.();
      disposeImagePage?.();
      unsubscribePublic();
      unsubscribeSettings();
      unsubscribeSession();
      youtube?.dispose();
      images?.dispose();
      hover.dispose();
      shortcuts.dispose();
      controller.dispose();
    });
  },
});
