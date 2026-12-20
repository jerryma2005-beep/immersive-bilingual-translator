import { extractBlocks, type ExtractedBlock } from './extractor';
import type { SiteRuleConfig } from './site-rules';

const SYNC_DELAY_MS = 260;

interface WatcherCallbacks {
  onVisible: (element: HTMLElement) => void;
  onDomChanged: () => void;
}

function isOwnMutationNode(node: Node): boolean {
  if (node instanceof Element && node.matches('.my-immersive-trans, my-immersive-root')) {
    return true;
  }
  return Boolean(node.parentElement?.closest('.my-immersive-trans, my-immersive-root'));
}

/** 管理 IntersectionObserver / MutationObserver 与节流；不持有翻译业务状态。 */
export class TranslationPageWatcher {
  private intersectionObserver: IntersectionObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private syncTimer: number | null = null;
  private running = false;
  private fullPage = false;

  constructor(
    private readonly rule: SiteRuleConfig | undefined,
    private readonly callbacks: WatcherCallbacks,
  ) {}

  start(): void {
    if (this.running) return;
    this.running = true;
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (!this.running) return;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.target instanceof HTMLElement) {
            this.callbacks.onVisible(entry.target);
          }
        }
      },
      { root: null, rootMargin: '100% 0px 100% 0px', threshold: 0 },
    );
    if (document.documentElement) {
      this.mutationObserver = new MutationObserver((records) => this.handleMutations(records));
      this.mutationObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
      });
    }
  }

  stop(): void {
    this.running = false;
    this.intersectionObserver?.disconnect();
    this.intersectionObserver = null;
    this.mutationObserver?.disconnect();
    this.mutationObserver = null;
    if (this.syncTimer !== null) window.clearTimeout(this.syncTimer);
    this.syncTimer = null;
  }

  observe(element: Element): void {
    this.intersectionObserver?.observe(element);
  }

  setFullPage(enabled: boolean): void {
    this.fullPage = enabled;
  }

  /** 重新扫描 DOM 并把所有候选块交给 IntersectionObserver（已观察的不会重复）。 */
  refresh(): ExtractedBlock[] {
    const blocks = extractBlocks(document, this.rule, { fullPage: this.fullPage });
    for (const block of blocks) this.observe(block.element);
    return blocks;
  }

  private handleMutations(records: MutationRecord[]): void {
    if (!this.running) return;
    const external = records.some((record) =>
      Array.from(record.addedNodes).some((node) => !isOwnMutationNode(node)),
    );
    if (!external) return;
    if (this.syncTimer !== null) window.clearTimeout(this.syncTimer);
    this.syncTimer = window.setTimeout(() => {
      this.syncTimer = null;
      if (this.running) this.callbacks.onDomChanged();
    }, SYNC_DELAY_MS);
  }
}
