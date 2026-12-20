import type { PublicSettings } from '@/src/types/settings';
import { getErrorMessage } from '@/src/utils/errors';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import type { ManagedItem } from './controller-types';
import { randomRequestId } from './controller-types';
import type { ExtractedBlock } from './extractor';
import { mountTranslationNode, renderItemTranslation } from './item-view';
import { createTranslationElement, saveDisplayStyle, setOriginalHidden } from './renderer';
import type { TranslationController } from './TranslationController';

const LOADING_TEXT = '翻译中…';

/** 单段悬停译文的临时节点与请求生命周期；不处理指针/键盘事件。 */
export class HoverPreview {
  private current: ManagedItem | null = null;
  private skippedBlock: HTMLElement | null = null;
  private generation = 0;

  constructor(private readonly page: TranslationController) {}

  containsNode(target: EventTarget | null): boolean {
    const node = this.current?.node;
    return Boolean(node && target instanceof Node && (target === node || node.contains(target)));
  }

  /** 指针当前位于 block 上：相同块不重复请求；已由自动翻译覆盖的块不再注入。 */
  show(block: ExtractedBlock, settings: PublicSettings): void {
    if (this.current?.element === block.element || this.skippedBlock === block.element) return;
    this.clear();
    if (this.isAlreadyTranslated(block.element)) {
      this.skippedBlock = block.element;
      return;
    }
    this.start(block.element, block.text, settings);
  }

  /** 清除临时译文、取消进行中的请求，并让晚到的响应失效。 */
  clear(): void {
    if (!this.current && !this.skippedBlock) return;
    this.generation += 1;
    this.skippedBlock = null;
    const item = this.current;
    this.current = null;
    if (!item) return;
    if (item.status === 'loading' && item.requestId) {
      void sendRuntimeMessage('translation/cancel', { requestId: item.requestId }).catch(
        () => undefined,
      );
    }
    item.node?.remove();
    item.node = null;
    if (item.element.isConnected) setOriginalHidden(item.element, item.savedDisplay, false);
  }

  private isAlreadyTranslated(element: HTMLElement): boolean {
    if (this.page.isActivelyManaging(element)) return true;
    const nodes: Element[] = [];
    if (element.tagName === 'LI' || element.tagName === 'TD' || element.tagName === 'TH') {
      for (const child of Array.from(element.children)) {
        if (child.classList.contains('my-immersive-trans')) nodes.push(child);
      }
    }
    const next = element.nextElementSibling;
    if (next?.classList.contains('my-immersive-trans')) nodes.push(next);
    return nodes.some(
      (node) =>
        node instanceof HTMLElement &&
        node.style.display !== 'none' &&
        node.getClientRects().length > 0,
    );
  }

  private start(element: HTMLElement, text: string, settings: PublicSettings): void {
    const node = createTranslationElement(LOADING_TEXT, settings.style);
    node.dataset.mitHover = 'true';
    node.dataset.mitHoverState = 'loading';
    node.style.opacity = '0.7';
    const requestId = randomRequestId();
    const item: ManagedItem = {
      element,
      originalText: text,
      status: 'loading',
      node,
      requestId,
      savedDisplay: saveDisplayStyle(element),
    };
    this.current = item;
    mountTranslationNode(element, node);
    const generation = this.generation;
    void this.requestTranslation(item, requestId, generation, settings);
  }

  private async requestTranslation(
    item: ManagedItem,
    requestId: string,
    generation: number,
    settings: PublicSettings,
  ): Promise<void> {
    try {
      const result = await sendRuntimeMessage('translation/translate', {
        requestId,
        texts: [item.originalText],
        from: settings.translation.sourceLang,
        to: settings.translation.targetLang,
      });
      if (generation !== this.generation || this.current !== item) return;
      const translated = result.translations[0];
      if (typeof translated !== 'string' || !translated.trim()) {
        throw new Error('翻译服务未返回有效译文');
      }
      item.status = 'done';
      item.requestId = null;
      renderItemTranslation(item, translated, result.engine, {
        ...settings,
        displayMode: 'bilingual',
      });
      if (item.node) {
        item.node.dataset.mitHover = 'true';
        item.node.dataset.mitHoverState = 'done';
      }
    } catch (error) {
      if (generation !== this.generation || this.current !== item) return;
      item.status = 'error';
      item.requestId = null;
      const node = item.node;
      if (!node) return;
      node.dataset.mitHoverState = 'error';
      node.style.removeProperty('opacity');
      node.textContent = `翻译失败：${getErrorMessage(error)}`;
    }
  }
}
