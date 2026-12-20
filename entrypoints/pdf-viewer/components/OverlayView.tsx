import type { PdfDocumentModel } from '@/src/types/pdf';
import type { PDFDocumentProxy } from '@/src/core/pdf/pdfjs';
import { PdfPageView } from './PdfPageView';

interface OverlayViewProps {
  pdfDocument: PDFDocumentProxy | null;
  model: PdfDocumentModel;
  translations: ReadonlyMap<string, string>;
  activeParagraphId: string | null;
  showOverlay: boolean;
  onSelectParagraph: (id: string) => void;
  onSelectPoint: (pageIndex: number, x: number, y: number) => void;
}

export function OverlayView({
  pdfDocument,
  model,
  translations,
  activeParagraphId,
  showOverlay,
  onSelectParagraph,
  onSelectPoint,
}: OverlayViewProps) {
  return (
    <div data-pdf-overlay-pane="true" className="h-full overflow-y-auto bg-slate-200/65">
      <div className="mx-auto max-w-[1040px] px-4 py-4 pb-24">
        <div className="mb-3 flex items-center justify-between rounded-xl border border-slate-200/80 bg-white/80 px-3.5 py-2 text-[11px] text-slate-500 backdrop-blur-sm">
          <span className="font-medium text-slate-700">原位双语叠加</span>
          <span>
            {showOverlay ? '译文浮层已显示；点击浮层可选中段落' : '译文浮层已隐藏，仅显示原始 PDF'}
          </span>
        </div>
        {model.pages.map((page) => (
          <PdfPageView
            key={page.index}
            pdfDocument={pdfDocument}
            pageModel={page}
            translations={translations}
            activeParagraphId={activeParagraphId}
            showOverlay={showOverlay}
            onSelectParagraph={onSelectParagraph}
            onSelectPoint={onSelectPoint}
          />
        ))}
      </div>
    </div>
  );
}
