import type { PdfDocumentModel, PdfTaskProgress } from '@/src/types/pdf';
import type { PDFDocumentProxy } from '@/src/core/pdf/pdfjs';

export type WorkspacePhase =
  | 'idle'
  | 'fetching'
  | 'extracting'
  | 'ready'
  | 'translating'
  | 'exporting'
  | 'error';

export interface PdfWorkspace {
  fileName: string | null;
  pdfDocument: PDFDocumentProxy | null;
  /** 原始 PDF 字节：供阅读器生成原位译文页面预览及导出复用。 */
  originalBytes: Uint8Array | null;
  model: PdfDocumentModel | null;
  translations: ReadonlyMap<string, string>;
  phase: WorkspacePhase;
  progress: PdfTaskProgress | null;
  error: string | null;
  openFile: (file: File) => Promise<void>;
  loadRemote: (url: string) => Promise<void>;
  translate: () => Promise<void>;
  cancel: () => void;
  exportPdf: () => Promise<string | null>;
  clearError: () => void;
}
