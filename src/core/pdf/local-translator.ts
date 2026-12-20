import type {
  IPdfLayoutTranslator,
  PdfTranslateOptions,
} from '@/src/types/pdf';
import { extractPdfModel } from './document-model';
import { exportLocalPdf } from './export-pdf';
import { loadBundledPdfFont } from './font';
import { openPdfDocument } from './pdfjs';
import { translatePdfParagraphs } from './translate-paragraphs';

async function readBytes(file: File | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
  if (file instanceof Uint8Array) return new Uint8Array(file);
  if (file instanceof ArrayBuffer) return new Uint8Array(file);
  return new Uint8Array(await file.arrayBuffer());
}

/** 阶段 4 模式 A：纯浏览器本地提取 → 三引擎翻译 → 遮罩/折行/字体嵌入 → PDF 导出。 */
export class LocalPdfLayoutTranslator implements IPdfLayoutTranslator {
  readonly mode = 'local' as const;

  async translateDocument(
    file: File | ArrayBuffer | Uint8Array,
    options: PdfTranslateOptions,
  ): Promise<Blob> {
    const bytes = await readBytes(file);
    options.onProgress?.({
      phase: 'extracting',
      completed: 0,
      total: 0,
      message: '正在加载 PDF',
    });
    const opened = await openPdfDocument(bytes);
    try {
      const model = await extractPdfModel(opened.document, options.onProgress);
      const translations = await translatePdfParagraphs(model.paragraphs, {
        from: options.from,
        to: options.to,
        signal: options.signal,
        onProgress: options.onProgress,
      });
      options.onProgress?.({
        phase: 'rendering',
        completed: 0,
        total: model.pages.length,
        message: '正在准备本地排版导出',
      });
      const fontBytes = await loadBundledPdfFont();
      const output = await exportLocalPdf({
        originalBytes: bytes,
        model,
        translations,
        fontBytes,
        onProgress: options.onProgress,
      });
      options.onProgress?.({
        phase: 'done',
        completed: model.pages.length,
        total: model.pages.length,
        message: 'PDF 翻译完成',
      });
      return new Blob([new Uint8Array(output)], { type: 'application/pdf' });
    } finally {
      await opened.destroy();
    }
  }
}
