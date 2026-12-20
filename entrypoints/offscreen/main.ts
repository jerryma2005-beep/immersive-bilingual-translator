import Tesseract from 'tesseract.js';
import { browser } from 'wxt/browser';
import { extractOcrPixelBlocks } from '@/src/core/image/ocr-blocks';
import type { OcrLanguage, OcrRunRequest, OcrRunResponse } from '@/src/types/image';
import { onOffscreenRequest } from '@/src/utils/messaging';

type OcrWorker = Awaited<ReturnType<typeof Tesseract.createWorker>>;

interface OcrJob {
  requestId: string;
  payload: OcrRunRequest;
  resolve: (result: OcrRunResponse) => void;
  reject: (error: Error) => void;
  cancelled: boolean;
}

let worker: OcrWorker | null = null;
let workerLanguagesKey = '';
let activeJob: OcrJob | null = null;
let pumping = false;
const queue: OcrJob[] = [];

function workerBaseUrl(): string {
  return browser.runtime.getURL('/tesseract/worker.min.js').replace(/\/worker\.min\.js$/, '');
}

async function createLocalWorker(languages: OcrLanguage[]): Promise<OcrWorker> {
  const base = workerBaseUrl();
  try {
    return await Tesseract.createWorker(languages, Tesseract.OEM.LSTM_ONLY, {
      workerPath: `${base}/worker.min.js`,
      corePath: `${base}/core`,
      langPath: `${base}/lang`,
      workerBlobURL: false,
      gzip: true,
      cacheMethod: 'write',
      // 不打印进程日志；避免把任何 OCR 文本写入控制台。
      logger: () => undefined,
      errorHandler: () => undefined,
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : '未知错误';
    throw new Error(`本地 OCR 初始化失败：${reason}`);
  }
}

async function getWorker(languages: OcrLanguage[]): Promise<OcrWorker> {
  const key = [...languages].sort().join('+');
  if (worker && workerLanguagesKey === key) return worker;
  if (worker) {
    try {
      await worker.terminate();
    } catch {
      // 旧 worker 终止失败时继续重建。
    }
    worker = null;
    workerLanguagesKey = '';
  }
  const created = await createLocalWorker(languages);
  worker = created;
  workerLanguagesKey = key;
  return created;
}

function isCancelled(job: OcrJob): boolean {
  return job.cancelled || activeJob !== job;
}

async function recognizeJob(job: OcrJob): Promise<OcrRunResponse> {
  if (job.cancelled) throw new Error('OCR 已取消');
  if (!Array.isArray(job.payload.languages) || job.payload.languages.length === 0) {
    throw new Error('至少选择一种 OCR 语言（eng / jpn / kor）');
  }
  if (!job.payload.imageDataUrl.startsWith('data:image/')) {
    throw new Error('OCR 需要图片 data URL');
  }
  const blob = await (await fetch(job.payload.imageDataUrl)).blob();
  if (isCancelled(job)) throw new Error('OCR 已取消');
  const current = await getWorker(job.payload.languages);
  if (isCancelled(job)) throw new Error('OCR 已取消');
  const result = await current.recognize(blob, {}, { blocks: true, text: false });
  if (isCancelled(job)) throw new Error('OCR 已取消');
  const blocks = extractOcrPixelBlocks({ blocks: result.data.blocks });
  return { blocks };
}

async function pump(): Promise<void> {
  if (pumping) return;
  pumping = true;
  try {
    while (queue.length > 0) {
      const job = queue.shift();
      if (!job) break;
      if (job.cancelled) {
        job.reject(new Error('OCR 已取消'));
        continue;
      }
      activeJob = job;
      try {
        job.resolve(await recognizeJob(job));
      } catch (error) {
        job.reject(error instanceof Error ? error : new Error('本地 OCR 识别失败'));
      } finally {
        if (activeJob === job) activeJob = null;
      }
    }
  } finally {
    pumping = false;
  }
}

function enqueue(payload: OcrRunRequest): Promise<OcrRunResponse> {
  return new Promise<OcrRunResponse>((resolve, reject) => {
    const job: OcrJob = {
      requestId: payload.requestId,
      payload,
      resolve,
      reject,
      cancelled: false,
    };
    queue.push(job);
    void pump();
  });
}

async function cancelJob(requestId: string): Promise<{ cancelled: boolean }> {
  let cancelled = false;
  for (const queued of queue) {
    if (queued.requestId === requestId && !queued.cancelled) {
      queued.cancelled = true;
      cancelled = true;
    }
  }
  if (activeJob && activeJob.requestId === requestId) {
    activeJob.cancelled = true;
    cancelled = true;
    const current = worker;
    worker = null;
    workerLanguagesKey = '';
    if (current) {
      try {
        await current.terminate();
      } catch {
        // 终止失败时 worker 会被丢弃，下一次 OCR 重新创建。
      }
    }
  }
  return { cancelled };
}

onOffscreenRequest('ocr/run', (payload) => enqueue(payload));
onOffscreenRequest('ocr/cancel', (payload) => cancelJob(payload.requestId));
