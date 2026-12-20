import type { PdfLayoutMode } from './settings';
import type { TranslateOptions } from './translation';

/** PDF 页面坐标系：经 PDF.js viewport 转换后的左上角原点坐标（scale = 1）。 */
export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type PdfParagraphKind = 'paragraph' | 'heading' | 'list' | 'formula' | 'toc';
export type PdfLockReason = 'formula';

export interface PdfParagraph {
  id: string;
  pageIndex: number;
  kind: PdfParagraphKind;
  /** 合并后的原文；页面文本是不可信输入，只作为翻译数据与 textContent 文本使用。 */
  text: string;
  bbox: PdfRect;
  /** 原文字号（viewport scale = 1 的 CSS px）。 */
  fontSize: number;
  lineCount: number;
  columnIndex: number;
  locked: boolean;
  lockReason?: PdfLockReason;
  /** 目录行右侧的原始页码（翻译时只发送标题，导出时恢复点线页码）。 */
  tocPageLabel?: string;
}

export interface PdfPageModel {
  index: number;
  width: number;
  height: number;
  paragraphs: PdfParagraph[];
}

export interface PdfDocumentModel {
  pageCount: number;
  pages: PdfPageModel[];
  paragraphs: PdfParagraph[];
}

export type PdfTaskPhase = 'extracting' | 'translating' | 'rendering' | 'done';

export interface PdfTaskProgress {
  phase: PdfTaskPhase;
  completed: number;
  total: number;
  message?: string;
}

export type PdfProgressListener = (progress: PdfTaskProgress) => void;

export interface PdfTranslateOptions extends TranslateOptions {
  onProgress?: PdfProgressListener;
}

/**
 * 阶段 4 的排版翻译抽象：
 * - local：纯浏览器本地提取/翻译/重排（LocalPdfLayoutTranslator）
 * - service：本地高精度服务适配层（ServicePdfLayoutTranslator，当前仅预留）
 */
export interface IPdfLayoutTranslator {
  readonly mode: PdfLayoutMode;
  translateDocument(
    file: File | ArrayBuffer | Uint8Array,
    options: PdfTranslateOptions,
  ): Promise<Blob>;
}
