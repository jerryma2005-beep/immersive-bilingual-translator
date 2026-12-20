import type { PublicSettings } from '@/src/types/settings';
import { AppError, getErrorMessage } from '@/src/utils/errors';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import {
  computeProgress, markErrorsPending, randomRequestId, releaseLoadingItems,
  type ManagedItem, type TranslationProgress, type TranslationProgressListener,
} from './controller-types';
import { refreshItemsTheme, renderItemTranslation, updateAllVisibility } from './item-view';
import { saveDisplayStyle, setOriginalHidden } from './renderer';
import { findSiteRule } from './site-rules';
import { TranslationPageWatcher } from './TranslationPageWatcher';

const FLUSH_DELAY_MS = 80;
const MAX_ITEMS_PER_REQUEST = 20;

/** 网页翻译总控：视口懒加载、动态内容、批量请求、取消、缓存恢复与双语渲染。 */
export class TranslationController {
  private settings: PublicSettings | null = null;
  private readonly items = new Map<HTMLElement, ManagedItem>();
  private readonly eligible = new Set<ManagedItem>();
  private readonly listeners = new Set<TranslationProgressListener>();
  private readonly inFlight = new Set<string>();
  private readonly watcher = new TranslationPageWatcher(findSiteRule(location.hostname), {
    onVisible: (element) => this.handleVisible(element),
    onDomChanged: () => this.syncFromDom(),
  });
  private flushTimer: number | null = null;
  private active = false;
  private paused = false;
  private fullPage = false;
  private disposed = false;
  private generation = 0;
  private error: string | null = null;

  constructor() {
    document.addEventListener('pagehide', this.handlePageHide);
  }

  private get isRunning(): boolean {
    return this.active && !this.paused && !this.disposed && this.settings !== null;
  }

  subscribe(listener: TranslationProgressListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  snapshot(): TranslationProgress {
    return computeProgress(this.items.values(), this.active, this.paused, this.error);
  }

  /** 强制整页模式：忽略正文根节点，整页扫描；关闭后恢复视口懒加载。 */
  setFullPage(enabled: boolean): void {
    if (this.disposed || this.fullPage === enabled) return;
    this.fullPage = enabled;
    this.watcher.setFullPage(enabled);
    if (this.isRunning) {
      this.syncFromDom();
      this.scheduleFlush();
    }
    this.emit();
  }

  /** 该文本块是否正由自动翻译流程处理（悬停单段据此避免重复请求）。 */
  isActivelyManaging(element: HTMLElement): boolean {
    return this.isRunning && this.items.has(element);
  }

  updateSettings(next: PublicSettings): void {
    if (this.disposed) return;
    const previous = this.settings;
    this.settings = next;
    const textSourceChanged = previous !== null &&
      (previous.translation.engine !== next.translation.engine ||
        previous.translation.targetLang !== next.translation.targetLang ||
        previous.translation.sourceLang !== next.translation.sourceLang);
    if (textSourceChanged) this.resetTranslations();
    else {
      refreshItemsTheme(this.items.values(), next.style);
      if (this.settings) updateAllVisibility(this.items.values(), this.active, this.settings.displayMode);
      if (previous === null && this.active) {
        this.observePending();
        this.scheduleFlush();
      }
    }
    this.emit();
  }

  setActive(active: boolean): void {
    if (this.disposed || this.active === active) return;
    this.active = active;
    if (!active) {
      this.watcher.stop();
      this.cancelInFlight();
    } else {
      this.error = null;
      markErrorsPending(this.items.values());
      this.watcher.start();
      this.syncFromDom();
      this.observePending();
      this.scheduleFlush();
    }
    if (this.settings) updateAllVisibility(this.items.values(), this.active, this.settings.displayMode);
    this.emit();
  }

  setPaused(paused: boolean): void {
    if (this.disposed || this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.watcher.stop();
      this.cancelInFlight();
    } else if (this.active) {
      this.error = null;
      markErrorsPending(this.items.values());
      this.watcher.start();
      this.syncFromDom();
      this.observePending();
      this.scheduleFlush();
    }
    this.emit();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.watcher.stop();
    this.cancelInFlight();
    if (this.flushTimer !== null) window.clearTimeout(this.flushTimer);
    this.flushTimer = null;
    document.removeEventListener('pagehide', this.handlePageHide);
    for (const item of this.items.values()) {
      item.node?.remove();
      if (item.element.isConnected) setOriginalHidden(item.element, item.savedDisplay, false);
    }
    this.items.clear();
    this.eligible.clear();
    this.listeners.clear();
  }

  private readonly handlePageHide = (): void => {
    this.watcher.stop();
    this.cancelInFlight();
  };

  private handleVisible(element: HTMLElement): void {
    if (!this.active || this.paused) return;
    const item = this.items.get(element);
    if (!item) return;
    this.eligible.add(item);
    if (item.status === 'pending') this.scheduleFlush();
  }

  private emit(): void {
    const value = this.snapshot();
    for (const listener of this.listeners) listener(value);
  }

  private syncFromDom(): void {
    if (this.disposed || !this.active || this.paused) return;
    for (const [element, item] of Array.from(this.items.entries())) {
      if (!element.isConnected) {
        this.items.delete(element);
        this.eligible.delete(item);
        item.node?.remove();
      }
    }
    const blocks = this.watcher.refresh();
    let textChanged = false;
    for (const block of blocks) {
      const existing = this.items.get(block.element);
      if (!existing) {
        const item: ManagedItem = {
          element: block.element,
          originalText: block.text,
          status: 'pending',
          node: null,
          requestId: null,
          savedDisplay: saveDisplayStyle(block.element),
        };
        this.items.set(block.element, item);
        if (this.fullPage) this.eligible.add(item);
        continue;
      }
      if (existing.status !== 'loading' && existing.originalText !== block.text) {
        existing.originalText = block.text;
        existing.node?.remove();
        existing.node = null;
        existing.status = 'pending';
        existing.requestId = null;
        textChanged = true;
        this.watcher.observe(block.element);
        if (this.fullPage) this.eligible.add(existing);
      } else if (this.fullPage && existing.status === 'pending') {
        this.eligible.add(existing);
      }
    }
    if (textChanged || this.fullPage) this.scheduleFlush();
    this.emit();
  }

  private observePending(): void {
    for (const item of this.items.values()) {
      if (item.status === 'pending' && item.element.isConnected) {
        this.watcher.observe(item.element);
      }
    }
  }

  private scheduleFlush(): void {
    if (!this.isRunning || this.flushTimer !== null || this.error !== null) return;
    this.flushTimer = window.setTimeout(() => {
      this.flushTimer = null;
      void this.flushPending();
    }, FLUSH_DELAY_MS);
  }

  private async flushPending(): Promise<void> {
    if (!this.isRunning || this.error !== null) return;
    const settings = this.settings;
    if (!settings) return;
    const batch = Array.from(this.eligible)
      .filter((item) => item.status === 'pending' && item.element.isConnected)
      .slice(0, MAX_ITEMS_PER_REQUEST);
    if (batch.length === 0) return;
    const requestId = randomRequestId();
    const generation = this.generation;
    for (const item of batch) {
      item.status = 'loading';
      item.requestId = requestId;
    }
    this.inFlight.add(requestId);
    this.emit();
    try {
      const result = await sendRuntimeMessage('translation/translate', {
        requestId,
        texts: batch.map((item) => item.originalText),
        from: settings.translation.sourceLang,
        to: settings.translation.targetLang,
      });
      if (generation !== this.generation) return;
      batch.forEach((item, index) => {
        if (item.status !== 'loading' || item.requestId !== requestId) return;
        const translated = result.translations[index];
        if (typeof translated === 'string' && translated.trim()) {
          item.status = 'done';
          renderItemTranslation(item, translated, result.engine, settings);
        } else {
          item.status = 'error';
        }
        item.requestId = null;
      });
      this.error = null;
      this.emit();
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof AppError && error.code === 'CANCELLED') return;
      for (const item of batch) {
        if (item.status === 'loading' && item.requestId === requestId) {
          item.status = 'error';
          item.requestId = null;
        }
      }
      this.error = getErrorMessage(error);
      this.emit();
    } finally {
      this.inFlight.delete(requestId);
      if (generation === this.generation && this.isRunning && this.error === null) {
        this.scheduleFlush();
      }
    }
  }

  private resetTranslations(): void {
    this.cancelInFlight();
    for (const item of this.items.values()) {
      item.node?.remove();
      item.node = null;
      item.status = 'pending';
      item.requestId = null;
      setOriginalHidden(item.element, item.savedDisplay, false);
    }
    this.error = null;
    this.observePending();
    this.scheduleFlush();
  }

  private cancelInFlight(): void {
    this.generation += 1;
    const ids = Array.from(this.inFlight);
    this.inFlight.clear();
    for (const id of ids) {
      void sendRuntimeMessage('translation/cancel', { requestId: id }).catch(() => undefined);
    }
    releaseLoadingItems(this.items.values());
  }
}
