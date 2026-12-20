import { useEffect, useRef } from 'react';
import { LoaderCircle } from 'lucide-react';
import type { PdfDocumentModel } from '@/src/types/pdf';
import type { PDFDocumentProxy } from '@/src/core/pdf/pdfjs';
import type { TranslatedPreviewPhase } from '../hooks/useTranslatedPreview';
import { PdfPageView } from './PdfPageView';

interface SideBySideViewProps {
  pdfDocument: PDFDocumentProxy | null;
  translatedPdfDocument: PDFDocumentProxy | null;
  previewPhase: TranslatedPreviewPhase;
  previewError: string | null;
  model: PdfDocumentModel;
  translations: ReadonlyMap<string, string>;
  activeParagraphId: string | null;
  onSelectParagraph: (id: string) => void;
  onSelectPoint: (pageIndex: number, x: number, y: number) => void;
}

function followScroll(source: HTMLDivElement, target: HTMLDivElement): void {
  const sourceRange = source.scrollHeight - source.clientHeight;
  const targetRange = target.scrollHeight - target.clientHeight;
  if (sourceRange <= 0 || targetRange <= 0) return;
  const targetTop = (source.scrollTop / sourceRange) * targetRange;
  if (Math.abs(target.scrollTop - targetTop) > 1) target.scrollTop = targetTop;
}

export function SideBySideView({
  pdfDocument,
  translatedPdfDocument,
  previewPhase,
  previewError,
  model,
  translations,
  activeParagraphId,
  onSelectParagraph,
  onSelectPoint,
}: SideBySideViewProps) {
  const leftRef = useRef<HTMLDivElement | null>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);

  // 原位译文 PDF 就绪后，右栏对齐到左栏当前滚动比例（两栏版式/页高一致）。
  useEffect(() => {
    if (!translatedPdfDocument) return;
    const left = leftRef.current;
    const right = rightRef.current;
    if (left && right) followScroll(left, right);
  }, [translatedPdfDocument]);

  // 点击任一侧 PDF 命中段落：左右两栏同时滚动到段落 BBox 中心并高亮同一段落。
  useEffect(() => {
    if (!activeParagraphId) return;
    const paragraph = model.paragraphs.find((item) => item.id === activeParagraphId);
    const left = leftRef.current;
    if (!paragraph || !left) return;
    const pageModel = model.pages[paragraph.pageIndex];
    const pageElement = left.querySelector<HTMLElement>(
      `[data-pdf-page="${paragraph.pageIndex}"]`,
    );
    if (!pageModel || !pageElement) return;
    const pageRect = pageElement.getBoundingClientRect();
    const containerRect = left.getBoundingClientRect();
    const scale = pageRect.height / Math.max(1, pageModel.height);
    const bboxCenter =
      (paragraph.bbox.y + paragraph.bbox.height / 2) * scale;
    const target =
      left.scrollTop +
      (pageRect.top - containerRect.top) +
      bboxCenter -
      left.clientHeight / 2;
    const maxScroll = Math.max(0, left.scrollHeight - left.clientHeight);
    left.scrollTop = Math.max(0, Math.min(maxScroll, target));
    const right = rightRef.current;
    if (right && translatedPdfDocument) followScroll(left, right);
  }, [activeParagraphId, model, translatedPdfDocument]);

  const onLeftScroll = (): void => {
    if (leftRef.current && rightRef.current) followScroll(leftRef.current, rightRef.current);
  };

  return (
    <div className="grid h-full min-h-0 grid-cols-1 grid-rows-2 lg:grid-cols-2 lg:grid-rows-1">
      <section className="flex min-h-0 flex-col border-b border-slate-200 lg:border-b-0 lg:border-r">
        <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-200 bg-white/80 px-4 text-[11px] backdrop-blur-sm">
          <span className="font-semibold text-slate-700">原始 PDF</span>
          <span className="text-slate-400">{model.pageCount} 页 · 点击文本可定位段落</span>
        </div>
        <div
          ref={leftRef}
          data-pdf-left-pane="true"
          onScroll={onLeftScroll}
          className="min-h-0 flex-1 overflow-y-auto bg-slate-200/65 p-4 pb-20"
        >
          {model.pages.map((page) => (
            <PdfPageView
              key={page.index}
              pdfDocument={pdfDocument}
              pageModel={page}
              translations={translations}
              activeParagraphId={activeParagraphId}
              showOverlay={false}
              onSelectParagraph={onSelectParagraph}
              onSelectPoint={onSelectPoint}
            />
          ))}
        </div>
      </section>

      <section className="flex min-h-0 flex-col">
        <div className="flex h-11 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white/80 px-4 backdrop-blur-sm">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="font-semibold text-slate-700">原位译文排版</span>
            <span className="text-slate-400">保留原版式 · 与左侧逐页对照</span>
          </div>
          {previewPhase === 'building' ? (
            <LoaderCircle size={13} className="animate-spin text-indigo-500" />
          ) : null}
        </div>
        <div
          ref={rightRef}
          data-pdf-right-pane="true"
          className="min-h-0 flex-1 overflow-y-auto bg-slate-200/65 p-4 pb-20"
        >
          {translatedPdfDocument ? (
            model.pages.map((page) => (
              <PdfPageView
                key={page.index}
                pdfDocument={translatedPdfDocument}
                pageModel={page}
                translations={translations}
                activeParagraphId={activeParagraphId}
                showOverlay={false}
                onSelectParagraph={onSelectParagraph}
                onSelectPoint={onSelectPoint}
              />
            ))
          ) : (
            <div
              data-pdf-preview-placeholder="true"
              className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/50 px-6 text-center"
            >
              {previewPhase === 'building' ? (
                <>
                  <LoaderCircle size={20} className="animate-spin text-indigo-500" />
                  <div className="text-[12px] font-medium text-slate-600">
                    正在按原版式生成译文页面…
                  </div>
                  <div className="text-[10.5px] text-slate-400">
                    遮罩原文、折行并嵌入字体，随后在右栏逐页显示
                  </div>
                </>
              ) : previewPhase === 'error' ? (
                <div className="text-[11.5px] leading-5 text-red-600">
                  生成原位译文页面失败：{previewError ?? '未知错误'}
                </div>
              ) : (
                <>
                  <div className="text-[12px] font-medium text-slate-600">原位译文将显示在这里</div>
                  <div className="text-[10.5px] leading-5 text-slate-400">
                    点击上方「翻译 PDF」后，右侧会生成与左侧同页同版式的译文 PDF 页面，
                    左侧滚动时右侧同步跟随，点击任一侧文本可双向高亮段落。
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
