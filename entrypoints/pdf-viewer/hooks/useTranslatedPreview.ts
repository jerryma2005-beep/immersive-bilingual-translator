import { useEffect, useRef, useState } from 'react';
import type { PdfDocumentModel } from '@/src/types/pdf';
import { buildTranslatedPdf } from '@/src/core/pdf/export-pdf';
import { loadBundledPdfFont } from '@/src/core/pdf/font';
import {
  openPdfDocument,
  type OpenedPdfDocument,
  type PDFDocumentProxy,
} from '@/src/core/pdf/pdfjs';
import { describePdfError } from '../lib/file-utils';

export type TranslatedPreviewPhase = 'idle' | 'building' | 'ready' | 'error';

export interface TranslatedPreviewState {
  document: PDFDocumentProxy | null;
  phase: TranslatedPreviewPhase;
  error: string | null;
}

const IDLE_STATE: TranslatedPreviewState = { document: null, phase: 'idle', error: null };

/**
 * 用模式 A 的同一套排版导出逻辑生成“单语原位译文 PDF”，再交给 PDF.js 渲染右栏。
 * 这样左右对照的右栏与原 PDF 同页同版式（遮罩、折行、字号缩放、嵌入字体），
 * 而不是结构化的段落文本流。
 */
export function useTranslatedPreview(
  originalBytes: Uint8Array | null,
  model: PdfDocumentModel | null,
  translations: ReadonlyMap<string, string>,
): TranslatedPreviewState {
  const [state, setState] = useState<TranslatedPreviewState>(IDLE_STATE);
  const openedRef = useRef<OpenedPdfDocument | null>(null);
  const generationRef = useRef(0);

  useEffect(() => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    const previous = openedRef.current;
    openedRef.current = null;
    if (previous) void previous.destroy().catch(() => undefined);
    if (!originalBytes || !model || translations.size === 0) {
      setState(IDLE_STATE);
      return;
    }
    setState({ document: null, phase: 'building', error: null });
    void (async () => {
      try {
        const fontBytes = await loadBundledPdfFont();
        const output = await buildTranslatedPdf(originalBytes, model, translations, fontBytes);
        if (generation !== generationRef.current) return;
        const opened = await openPdfDocument(output);
        if (generation !== generationRef.current) {
          void opened.destroy().catch(() => undefined);
          return;
        }
        openedRef.current = opened;
        setState({ document: opened.document, phase: 'ready', error: null });
      } catch (caught) {
        if (generation !== generationRef.current) return;
        setState({ document: null, phase: 'error', error: describePdfError(caught) });
      }
    })();
    return () => {
      if (generationRef.current === generation) generationRef.current += 1;
      const opened = openedRef.current;
      openedRef.current = null;
      if (opened) void opened.destroy().catch(() => undefined);
    };
  }, [model, originalBytes, translations]);

  return state;
}
