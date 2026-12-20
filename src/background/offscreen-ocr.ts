import { browser } from 'wxt/browser';
import type { OcrLanguage, OcrRunResponse } from '@/src/types/image';
import { sendOffscreenMessage } from '@/src/utils/messaging';

let creating: Promise<void> | null = null;

/** 确保 offscreen OCR 文档存在（Chrome MV3 offscreen API）；并发调用共享同一个创建 Promise。 */
export async function ensureOffscreenDocument(): Promise<void> {
  const offscreen = browser.offscreen;
  if (await offscreen.hasDocument()) return;
  if (!creating) {
    creating = offscreen
      .createDocument({
        url: 'offscreen.html',
        reasons: [offscreen.Reason.WORKERS],
        justification: '在本地离线运行 Tesseract.js WebAssembly OCR，处理用户主动翻译的图片',
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (/single offscreen|already exists/i.test(message)) return;
        throw error;
      })
      .finally(() => {
        creating = null;
      });
  }
  await creating;
}

export async function runOffscreenOcr(
  requestId: string,
  imageDataUrl: string,
  languages: OcrLanguage[],
): Promise<OcrRunResponse> {
  try {
    await ensureOffscreenDocument();
    return await sendOffscreenMessage('ocr/run', { requestId, imageDataUrl, languages });
  } catch (error) {
    const message = error instanceof Error ? error.message : '本地 OCR 失败';
    throw new Error(`内置 Tesseract OCR 失败：${message}`);
  }
}

export async function cancelOffscreenOcr(requestId: string): Promise<void> {
  try {
    if (!(await browser.offscreen.hasDocument())) return;
    await sendOffscreenMessage('ocr/cancel', { requestId });
  } catch {
    // 取消是 best-effort：offscreen 文档关闭/尚未创建时无需报错。
  }
}
