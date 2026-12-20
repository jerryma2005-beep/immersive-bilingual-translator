import { browser, type PublicPath } from 'wxt/browser';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy } from 'pdfjs-dist';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

// 扩展页中的 worker 与 cmap/字体/wasm 资源全部来自扩展包本身（MV3 CSP 允许）。
GlobalWorkerOptions.workerSrc = workerSrc;

export type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';

export interface OpenedPdfDocument {
  document: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

function assetDirectory(entryPath: PublicPath): string {
  const url = browser.runtime.getURL(entryPath);
  return url.slice(0, url.lastIndexOf('/') + 1);
}

/** 从原始 PDF 字节创建 PDF.js 文档代理；传入副本避免 PDF.js transfer 后原字节不可用。 */
export async function openPdfDocument(data: Uint8Array): Promise<OpenedPdfDocument> {
  const task = getDocument({
    data: new Uint8Array(data),
    cMapUrl: assetDirectory('/pdfjs/cmaps/78-EUC-H.bcmap'),
    cMapPacked: true,
    standardFontDataUrl: assetDirectory('/pdfjs/standard_fonts/FoxitSerif.pfb'),
    wasmUrl: assetDirectory('/pdfjs/wasm/openjpeg.wasm'),
  });
  const document = await task.promise;
  return { document, destroy: () => task.destroy() };
}
