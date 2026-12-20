import { createRoot } from 'react-dom/client';
import { defineContentScript } from 'wxt/utils/define-content-script';
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root';
import { TranslationController } from '@/src/core/dom/TranslationController';
import { PageShortcutController } from '@/src/core/dom/PageShortcutController';
import { HoverTranslationController } from '@/src/core/dom/HoverTranslationController';
import { YouTubeSubtitleController } from '@/src/core/youtube/controller';
import { isYouTubeHost } from '@/src/core/youtube/url';
import { ImageTranslationController } from '@/src/core/image/controller';
import { usePublicSettingsStore } from '@/src/store/public-settings';
import { onTabRequest } from '@/src/utils/messaging';
import { FloatingBall } from './FloatingBall';
import './style.css';

const ISOLATED_EVENTS = [
  'click',
  'dblclick',
  'mousedown',
  'mouseup',
  'pointerdown',
  'pointerup',
  'keydown',
  'keyup',
  'keypress',
  'wheel',
  'touchstart',
  'touchend',
];

export default defineContentScript({
  matches: ['<all_urls>'],
  cssInjectionMode: 'ui',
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
    }

    let unsubscribeSettings: (() => void) | null = null;
    if (youtube || images) {
      void usePublicSettingsStore.getState().hydrate();
      let lastSettings = usePublicSettingsStore.getState().settings;
      youtube?.setSettings(lastSettings);
      images?.setSettings(lastSettings);
      unsubscribeSettings = usePublicSettingsStore.subscribe((state) => {
        if (state.settings === lastSettings) return;
        lastSettings = state.settings;
        youtube?.setSettings(state.settings);
        images?.setSettings(state.settings);
      });
    }

    ctx.onInvalidated(() => {
      disposeYouTubeTab?.();
      disposeImageTab?.();
      unsubscribeSettings?.();
      youtube?.dispose();
      images?.dispose();
      hover.dispose();
      shortcuts.dispose();
      controller.dispose();
    });
    const ui = await createShadowRootUi(ctx, {
      name: 'my-immersive-root',
      position: 'inline',
      anchor: 'body',
      isolateEvents: ISOLATED_EVENTS,
      onMount(container) {
        const root = createRoot(container);
        root.render(
          <FloatingBall
            controller={controller}
            onTranslateImages={() => images?.translatePageImages() ?? 0}
          />,
        );
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });

    // 宿主节点的 0 尺寸/固定定位/事件穿透规则写在 style.css 的 :host 中。
    // 它必须位于 Shadow Root 内才能压过 WXT 的 `:host { all: initial !important }`。
    ui.mount();
  },
});
