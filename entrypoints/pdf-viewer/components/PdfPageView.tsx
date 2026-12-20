import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { PdfPageModel, PdfParagraph } from '@/src/types/pdf';
import type { PDFDocumentProxy } from '@/src/core/pdf/pdfjs';
import { cn } from '@/src/utils/cn';
import { usePdfPageCanvas } from '../hooks/usePdfPageCanvas';

interface PdfPageViewProps {
  pdfDocument: PDFDocumentProxy | null;
  pageModel: PdfPageModel;
  translations: ReadonlyMap<string, string>;
  activeParagraphId: string | null;
  showOverlay: boolean;
  onSelectParagraph: (id: string) => void;
  onSelectPoint: (pageIndex: number, x: number, y: number) => void;
}

function boxStyle(paragraph: PdfParagraph, page: PdfPageModel): CSSProperties {
  return {
    left: `${(paragraph.bbox.x / page.width) * 100}%`,
    top: `${(paragraph.bbox.y / page.height) * 100}%`,
    width: `${(paragraph.bbox.width / page.width) * 100}%`,
    height: `${(paragraph.bbox.height / page.height) * 100}%`,
  };
}

export function PdfPageView({
  pdfDocument,
  pageModel,
  translations,
  activeParagraphId,
  showOverlay,
  onSelectParagraph,
  onSelectPoint,
}: PdfPageViewProps) {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);
  const canvasRef = usePdfPageCanvas(pdfDocument, pageModel.index, visible);

  useEffect(() => {
    const element = wrapperRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true);
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const activeParagraph = pageModel.paragraphs.find(
    (paragraph) => paragraph.id === activeParagraphId,
  );
  const activeHasOverlay = Boolean(
    activeParagraph && showOverlay && !activeParagraph.locked && translations.get(activeParagraph.id),
  );

  const handleClick = (event: MouseEvent<HTMLDivElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((event.clientX - rect.left) / rect.width) * pageModel.width;
    const y = ((event.clientY - rect.top) / rect.height) * pageModel.height;
    onSelectPoint(pageModel.index, x, y);
  };

  return (
    <div
      ref={wrapperRef}
      data-pdf-page={pageModel.index}
      aria-label={`PDF 第 ${pageModel.index + 1} 页`}
      className="relative mx-auto mb-6 w-full max-w-[900px] cursor-pointer overflow-hidden rounded-lg bg-white shadow-card ring-1 ring-slate-200 [container-type:inline-size]"
      style={{ aspectRatio: `${pageModel.width} / ${pageModel.height}` }}
      onClick={handleClick}
    >
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-slate-400">
        第 {pageModel.index + 1} 页
      </div>
      <canvas ref={canvasRef} className="relative block h-full w-full" />

      {showOverlay
        ? pageModel.paragraphs.map((paragraph) => {
            if (paragraph.locked) return null;
            const translation = translations.get(paragraph.id)?.trim();
            if (!translation) return null;
            const displayTranslation = paragraph.tocPageLabel
              ? `${translation} …… ${paragraph.tocPageLabel}`
              : translation;
            const active = paragraph.id === activeParagraphId;
            const sourceLength = paragraph.text.replace(/\s+/g, '').length;
            const targetLength = displayTranslation.replace(/\s+/g, '').length;
            const lengthFit = Math.max(
              0.55,
              Math.min(1, Math.sqrt(sourceLength / Math.max(1, targetLength))),
            );
            return (
              <div
                key={`overlay-${paragraph.id}`}
                data-pdf-overlay-paragraph={paragraph.id}
                aria-label={`第 ${paragraph.id} 段译文浮层`}
                title={displayTranslation}
                className={cn(
                  'absolute overflow-hidden whitespace-pre-wrap break-words rounded-[2px] bg-white/95 p-[0.1em] text-slate-900 shadow-sm',
                  active && 'z-10 ring-2 ring-indigo-500 ring-offset-1',
                )}
                style={{
                  ...boxStyle(paragraph, pageModel),
                  fontSize: `${Math.max(0.45, (paragraph.fontSize / pageModel.width) * 100 * lengthFit)}cqw`,
                  lineHeight: 1.18,
                }}
                onClick={(event) => {
                  event.stopPropagation();
                  onSelectParagraph(paragraph.id);
                }}
              >
                {displayTranslation}
              </div>
            );
          })
        : null}

      {activeParagraph && !activeHasOverlay ? (
        <div
          data-pdf-active-highlight={activeParagraph.id}
          className="pointer-events-none absolute z-10 rounded-[2px] border-2 border-indigo-500 bg-indigo-400/10 shadow-[0_0_0_3px_rgba(99,102,241,0.18)]"
          style={boxStyle(activeParagraph, pageModel)}
        />
      ) : null}
    </div>
  );
}
