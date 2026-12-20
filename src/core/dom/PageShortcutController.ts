import { usePageSessionStore } from '@/src/store/page-session';
import { usePublicSettingsStore } from '@/src/store/public-settings';
import { matchesShortcut } from '@/src/utils/shortcut';
import { isHostAllowed } from '@/src/utils/site';

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input,textarea,select,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],[role="textbox"]',
    ),
  );
}

/** 监听页面级快捷键：双语/原文切换与强制整页模式（悬停由 HoverTranslationController 处理）。 */
export class PageShortcutController {
  attach(): void {
    document.addEventListener('keydown', this.onKeyDown, true);
  }

  dispose(): void {
    document.removeEventListener('keydown', this.onKeyDown, true);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.isComposing || event.defaultPrevented) return;
    if (isEditableTarget(event.target)) return;
    const settings = usePublicSettingsStore.getState().settings;
    if (!settings) return;
    if (!isHostAllowed(settings.siteRules, location.hostname)) return;
    if (matchesShortcut(event, settings.shortcuts.toggleBilingual)) {
      event.preventDefault();
      event.stopPropagation();
      usePageSessionStore.getState().toggleEnabled();
      return;
    }
    if (matchesShortcut(event, settings.shortcuts.translateFullPage)) {
      event.preventDefault();
      event.stopPropagation();
      usePageSessionStore.getState().toggleForceFullPage();
    }
  };
}
