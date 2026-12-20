import { createAbortError, throwIfAborted } from './errors';

interface QueueItem {
  run: (signal: AbortSignal) => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (reason?: unknown) => void;
  signal?: AbortSignal;
  cleanup?: () => void;
}

const NEVER_ABORTED = new AbortController().signal;

/** 可动态调整并发的 FIFO 队列；排队中的任务在取消时会立刻出队并拒绝。 */
export class TaskQueue {
  private readonly waiting: QueueItem[] = [];
  private active = 0;
  private maxConcurrency: number;

  constructor(concurrency = 4) {
    this.maxConcurrency = Math.min(10, Math.max(1, Math.round(concurrency)));
  }

  get concurrency(): number {
    return this.maxConcurrency;
  }

  get activeCount(): number {
    return this.active;
  }

  get waitingCount(): number {
    return this.waiting.length;
  }

  setConcurrency(value: number): void {
    this.maxConcurrency = Math.min(10, Math.max(1, Math.round(value) || 1));
    this.drain();
  }

  enqueue<T>(task: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
    let resolveOuter!: (value: T | PromiseLike<T>) => void;
    let rejectOuter!: (reason?: unknown) => void;
    const promise = new Promise<T>((resolve, reject) => {
      resolveOuter = resolve;
      rejectOuter = reject;
    });
    if (signal?.aborted) {
      rejectOuter(createAbortError());
      return promise;
    }

    const item: QueueItem = {
      run: task as (signal: AbortSignal) => Promise<unknown>,
      resolve: (value) => resolveOuter(value as T),
      reject: rejectOuter,
      signal,
    };
    if (signal) {
      const onAbort = () => {
        const index = this.waiting.indexOf(item);
        if (index >= 0) {
          this.waiting.splice(index, 1);
          item.cleanup?.();
          item.reject(createAbortError());
        }
      };
      signal.addEventListener('abort', onAbort, { once: true });
      item.cleanup = () => signal.removeEventListener('abort', onAbort);
    }
    this.waiting.push(item);
    this.drain();
    return promise;
  }

  /** 清空等待中的任务并拒绝它们（正在运行的任务依赖各自 signal）。 */
  clear(reason = createAbortError()): void {
    while (this.waiting.length > 0) {
      const item = this.waiting.shift();
      item?.cleanup?.();
      item?.reject(reason);
    }
  }

  private drain(): void {
    while (this.active < this.maxConcurrency && this.waiting.length > 0) {
      const item = this.waiting.shift();
      if (!item) break;
      if (item.signal?.aborted) {
        item.cleanup?.();
        item.reject(createAbortError());
        continue;
      }
      this.active += 1;
      void Promise.resolve()
        .then(() => {
          throwIfAborted(item.signal);
          return item.run(item.signal ?? NEVER_ABORTED);
        })
        .then(
          (value) => item.resolve(value),
          (error: unknown) => item.reject(error),
        )
        .finally(() => {
          item.cleanup?.();
          this.active -= 1;
          this.drain();
        });
    }
  }
}
