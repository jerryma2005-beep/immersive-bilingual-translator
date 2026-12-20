import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { PDFDocumentProxy } from '@/src/core/pdf/pdfjs';

const RENDER_SCALE = 1.4;

/** 把一个 PDF 页面渲染到 canvas；卸载/依赖变化时取消 RenderTask，避免异步重叠。 */
export function usePdfPageCanvas(
  pdfDocument: PDFDocumentProxy | null,
  pageIndex: number,
  active: boolean,
): RefObject<HTMLCanvasElement> {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdfDocument || !canvas || !active) return;
    let cancelled = false;
    let renderTask: ReturnType<Awaited<ReturnType<PDFDocumentProxy['getPage']>>['render']> | null = null;
    void pdfDocument
      .getPage(pageIndex + 1)
      .then((page) => {
        if (cancelled) return;
        const viewport = page.getViewport({ scale: RENDER_SCALE });
        const ratio = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
        canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
        renderTask = page.render({
          canvas,
          viewport,
          transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
        });
        return renderTask.promise;
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof Error && error.name === 'RenderingCancelledException') return;
        console.error('PDF 页面渲染失败', error);
      });
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [active, pageIndex, pdfDocument]);

  return canvasRef;
}
