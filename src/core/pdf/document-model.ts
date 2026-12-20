import type { PdfDocumentModel, PdfProgressListener } from '@/src/types/pdf';
import {
  extractPageLines,
  isPdfTextItem,
  type PdfTextItemLike,
  type RawPdfPage,
} from './extract-lines';
import { buildDocumentModel } from './paragraphs';
import type { PDFDocumentProxy } from './pdfjs';

/**
 * 用 PDF.js getTextContent() 提取每页文本项，再合并为段落模型。
 * 提取阶段只读文档，不修改任何页面/存储。
 */
export async function extractPdfModel(
  document: PDFDocumentProxy,
  onProgress?: PdfProgressListener,
): Promise<PdfDocumentModel> {
  const rawPages: RawPdfPage[] = [];
  const total = document.numPages;
  for (let pageNumber = 1; pageNumber <= total; pageNumber += 1) {
    const page = await document.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    const items: PdfTextItemLike[] = [];
    for (const item of content.items) {
      if (isPdfTextItem(item)) items.push(item);
    }
    const lines = extractPageLines(
      pageNumber - 1,
      {
        width: viewport.width,
        height: viewport.height,
        transform: viewport.transform,
      },
      items,
      content.styles,
    );
    rawPages.push({
      index: pageNumber - 1,
      width: viewport.width,
      height: viewport.height,
      lines,
    });
    onProgress?.({
      phase: 'extracting',
      completed: pageNumber,
      total,
      message: `提取文本 ${pageNumber}/${total} 页`,
    });
  }
  return buildDocumentModel(rawPages);
}
