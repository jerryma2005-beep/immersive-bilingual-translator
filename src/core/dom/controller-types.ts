import type { SavedDisplayStyle } from './renderer';

export type ItemStatus = 'pending' | 'loading' | 'done' | 'error';

export interface ManagedItem {
  element: HTMLElement;
  originalText: string;
  status: ItemStatus;
  node: HTMLElement | null;
  requestId: string | null;
  savedDisplay: SavedDisplayStyle;
}

export interface TranslationProgress {
  active: boolean;
  paused: boolean;
  completed: number;
  loading: number;
  pending: number;
  failed: number;
  error: string | null;
}

export type TranslationProgressListener = (progress: TranslationProgress) => void;

export function computeProgress(
  items: Iterable<ManagedItem>,
  active: boolean,
  paused: boolean,
  error: string | null,
): TranslationProgress {
  let completed = 0;
  let loading = 0;
  let pending = 0;
  let failed = 0;
  for (const item of items) {
    if (item.status === 'done') completed += 1;
    else if (item.status === 'loading') loading += 1;
    else if (item.status === 'pending') pending += 1;
    else failed += 1;
  }
  return { active, paused, completed, loading, pending, failed, error };
}

export function randomRequestId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return `t-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** 失败项回到待翻译状态（重新启用或继续翻译时调用）。 */
export function markErrorsPending(items: Iterable<ManagedItem>): void {
  for (const item of items) {
    if (item.status !== 'error') continue;
    item.status = 'pending';
    item.requestId = null;
  }
}

/** 取消进行中的请求后，把仍在 loading 的条目放回待翻译队列。 */
export function releaseLoadingItems(items: Iterable<ManagedItem>): void {
  for (const item of items) {
    if (item.status !== 'loading') continue;
    item.status = 'pending';
    item.requestId = null;
  }
}
