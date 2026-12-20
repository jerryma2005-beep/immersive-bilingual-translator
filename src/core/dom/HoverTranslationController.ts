import type { PublicSettings } from '@/src/types/settings';
import { usePublicSettingsStore } from '@/src/store/public-settings';
import { usePageSessionStore } from '@/src/store/page-session';
import { isHostAllowed } from '@/src/utils/site';
import {
  isModifierPressed,
  modifierFromKey,
  normalizeHoverModifier,
  type HoverModifier,
} from './hover-modifiers';
import { findHoverBlock } from './hover-target';
import { HoverPreview } from './HoverPreview';
import { findSiteRule, type SiteRuleConfig } from './site-rules';
import type { TranslationController } from './TranslationController';

/**
 * 按住配置的修饰键并悬停单个段落时，按需请求并注入一条临时译文。
 * 松开修饰键、移出段落或页面失焦时立即移除临时译文并取消未完成请求。
 */
export class HoverTranslationController {
  private readonly rule: SiteRuleConfig | undefined = findSiteRule(location.hostname);
  private attached = false;
  private lastTarget: EventTarget | null = null;
  private frame: number | null = null;
  private unsubscribe: (() => void) | undefined;
  private unsubscribeSession: (() => void) | undefined;
  private readonly preview: HoverPreview;

  constructor(page: TranslationController) {
    this.preview = new HoverPreview(page);
  }

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    document.addEventListener('pointermove', this.onPointerMove, { capture: true, passive: true });
    document.addEventListener('pointerout', this.onPointerOut, true);
    document.addEventListener('pointercancel', this.onPointerEnd, true);
    document.addEventListener('keydown', this.onKeyDown, true);
    document.addEventListener('keyup', this.onKeyUp, true);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('pagehide', this.onPointerEnd);
    this.unsubscribe = usePublicSettingsStore.subscribe((state, previous) => {
      if (state.settings !== previous.settings) this.resetPreview();
    });
    this.unsubscribeSession = usePageSessionStore.subscribe((state, previous) => {
      if (
        state.enabled !== previous.enabled ||
        state.paused !== previous.paused ||
        state.forceFullPage !== previous.forceFullPage
      ) {
        this.resetPreview();
      }
    });
  }

  dispose(): void {
    if (!this.attached) return;
    this.attached = false;
    document.removeEventListener('pointermove', this.onPointerMove, true);
    document.removeEventListener('pointerout', this.onPointerOut, true);
    document.removeEventListener('pointercancel', this.onPointerEnd, true);
    document.removeEventListener('keydown', this.onKeyDown, true);
    document.removeEventListener('keyup', this.onKeyUp, true);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('pagehide', this.onPointerEnd);
    this.unsubscribe?.();
    this.unsubscribe = undefined;
    this.unsubscribeSession?.();
    this.unsubscribeSession = undefined;
    this.lastTarget = null;
    this.resetPreview();
  }

  private getHoverState(): { settings: PublicSettings; modifier: HoverModifier } | null {
    const settings = usePublicSettingsStore.getState().settings;
    if (!settings || !isHostAllowed(settings.siteRules, location.hostname)) return null;
    const modifier = normalizeHoverModifier(settings.shortcuts.hoverTranslate);
    return modifier ? { settings, modifier } : null;
  }

  private readonly onPointerMove = (event: PointerEvent): void => {
    if (event.pointerType === 'touch') {
      this.lastTarget = null;
      this.resetPreview();
      return;
    }
    this.lastTarget = event.target;
    const state = this.getHoverState();
    if (!state || !isModifierPressed(event, state.modifier)) {
      if (this.frame !== null) this.resetPreview();
      else this.preview.clear();
      return;
    }
    if (this.preview.containsNode(event.target)) return;
    this.scheduleFrame();
  };

  private readonly onPointerOut = (event: PointerEvent): void => {
    if (event.relatedTarget) return;
    this.lastTarget = null;
    this.resetPreview();
  };

  private readonly onPointerEnd = (): void => {
    this.lastTarget = null;
    this.resetPreview();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    const modifier = modifierFromKey(event.key);
    if (!modifier) return;
    const state = this.getHoverState();
    if (!state || state.modifier !== modifier || !isModifierPressed(event, modifier)) return;
    if (!this.lastTarget) return;
    this.cancelFrame();
    this.checkTarget(this.lastTarget);
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const state = this.getHoverState();
    if (state && isModifierPressed(event, state.modifier)) return;
    this.resetPreview();
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.resetPreview();
  };

  private readonly onBlur = (): void => {
    this.lastTarget = null;
    this.resetPreview();
  };

  private resetPreview(): void {
    this.cancelFrame();
    this.preview.clear();
  }

  private scheduleFrame(): void {
    if (this.frame !== null) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = null;
      this.checkTarget(this.lastTarget);
    });
  }

  private cancelFrame(): void {
    if (this.frame === null) return;
    cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  private checkTarget(target: EventTarget | null): void {
    const state = this.getHoverState();
    if (!state) {
      this.preview.clear();
      return;
    }
    if (this.preview.containsNode(target)) return;
    const block = findHoverBlock(target, this.rule);
    if (!block) {
      this.preview.clear();
      return;
    }
    this.preview.show(block, state.settings);
  }
}
