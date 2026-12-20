import { engineManager } from '@/src/core/engines/EngineManager';
import { normalizeImageText } from '@/src/core/image/geometry';
import { pixelBlocksToNormalized } from '@/src/core/image/ocr-blocks';
import type { ImageTextBlock, ImageTranslateResult } from '@/src/types/image';
import { isRecord } from '@/src/types/messages';
import { AppError, getErrorMessage } from '@/src/utils/errors';
import { readSettings } from '@/src/utils/settings-storage';
import { callLocalOcr } from './image-local-ocr';
import { loadImageSource } from './image-source';
import { callVisionModel } from './image-vision';
import { cancelOffscreenOcr, runOffscreenOcr } from './offscreen-ocr';

interface ImageJob {
  controller: AbortController;
  translationRequestId: string;
}

const activeJobs = new Map<string, ImageJob>();

function invalid(message: string): never {
  throw new AppError('INVALID_PAYLOAD', message);
}

/**
 * 图片/漫画翻译总管线（只在 Background 执行）：
 * 拉取图片 → 管线 A Vision（直接返回译文）或 管线 B 本地 OCR（内置 Tesseract / 本地 HTTP）+ 三引擎翻译
 * → 返回无 CORS 污染的 data URL 与规范文字块。请求支持 image/cancel 取消。
 */
export async function translateImagePayload(
  payload: unknown,
  referer: string | undefined,
): Promise<ImageTranslateResult> {
  if (!isRecord(payload)) invalid('image/translate 的 payload 必须是对象');
  const { requestId, mangaMode, imageUrl, imageDataUrl } = payload;
  if (typeof requestId !== 'string' || !requestId || requestId.length > 100) {
    invalid('image requestId 不合法');
  }
  if (typeof mangaMode !== 'boolean') invalid('mangaMode 必须是布尔值');
  if (imageUrl !== undefined && typeof imageUrl !== 'string') invalid('imageUrl 必须是字符串');
  if (imageDataUrl !== undefined && typeof imageDataUrl !== 'string') {
    invalid('imageDataUrl 必须是字符串');
  }
  const previous = activeJobs.get(requestId);
  if (previous) previous.controller.abort();
  const controller = new AbortController();
  const job: ImageJob = { controller, translationRequestId: `${requestId}-t` };
  activeJobs.set(requestId, job);
  try {
    const settings = await readSettings();
    const image = await loadImageSource(
      { ...(imageUrl ? { imageUrl } : {}), ...(imageDataUrl ? { imageDataUrl } : {}) },
      referer,
      controller.signal,
    );
    const targetLang = settings.translation.targetLang;
    if (settings.image.pipeline === 'vision') {
      const vision = await callVisionModel({
        imageDataUrl: image.dataUrl,
        imageHeightOverWidth: image.height / image.width,
        targetLang,
        mangaMode,
        settings,
        signal: controller.signal,
      });
      return {
        imageDataUrl: image.dataUrl,
        width: image.width,
        height: image.height,
        blocks: vision.blocks,
        pipeline: 'vision',
        model: vision.model,
      };
    }

    let blocks: ImageTextBlock[];
    let pipeline: 'ocr' | 'local';
    if (settings.image.ocrBackend === 'local') {
      pipeline = 'local';
      const local = await callLocalOcr({
        serviceUrl: settings.image.localOcrUrl,
        base64: image.base64,
        mimeType: image.mimeType,
        width: image.width,
        height: image.height,
        languages: settings.image.ocrLanguages,
        mangaMode,
        signal: controller.signal,
      });
      blocks = local.blocks;
    } else {
      pipeline = 'ocr';
      const ocr = await runOffscreenOcr(requestId, image.dataUrl, settings.image.ocrLanguages);
      if (controller.signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
      blocks = pixelBlocksToNormalized(ocr.blocks, image.width, image.height);
    }
    if (blocks.length === 0) {
      return {
        imageDataUrl: image.dataUrl,
        width: image.width,
        height: image.height,
        blocks: [],
        pipeline,
        model: pipeline === 'ocr' ? `tesseract:${settings.image.ocrLanguages.join('+')}` : 'local-ocr',
      };
    }
    const result = await engineManager.translate({
      requestId: job.translationRequestId,
      texts: blocks.map((block) => block.original_text),
      to: targetLang,
      ...(mangaMode ? { purpose: 'manga' as const } : {}),
    });
    if (controller.signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    if (result.translations.length !== blocks.length) {
      throw new AppError('IMAGE_FAILED', '翻译结果数量与 OCR 文字块数量不一致');
    }
    const translated: ImageTextBlock[] = blocks.map((block, index) => ({
      ...block,
      translated_text: normalizeImageText(result.translations[index] ?? '') || block.original_text,
    }));
    return {
      imageDataUrl: image.dataUrl,
      width: image.width,
      height: image.height,
      blocks: translated,
      pipeline,
      model: result.model,
    };
  } catch (error) {
    if (controller.signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    if (error instanceof AppError) throw error;
    throw new AppError('IMAGE_FAILED', getErrorMessage(error));
  } finally {
    if (activeJobs.get(requestId) === job) activeJobs.delete(requestId);
  }
}

export function cancelImagePayload(payload: unknown): { cancelled: boolean } {
  if (!isRecord(payload) || typeof payload.requestId !== 'string' || !payload.requestId) {
    invalid('image/cancel 需要 requestId');
  }
  const job = activeJobs.get(payload.requestId);
  if (!job) return { cancelled: false };
  activeJobs.delete(payload.requestId);
  job.controller.abort();
  void engineManager.cancel(job.translationRequestId);
  void cancelOffscreenOcr(payload.requestId);
  return { cancelled: true };
}
