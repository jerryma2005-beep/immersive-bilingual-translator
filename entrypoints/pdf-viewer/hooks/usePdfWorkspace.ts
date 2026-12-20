import { useCallback, useEffect, useRef, useState } from 'react';
import type { PdfDocumentModel, PdfTaskProgress } from '@/src/types/pdf';
import type { Settings } from '@/src/types/settings';
import { exportLocalPdf } from '@/src/core/pdf/export-pdf';
import { loadBundledPdfFont } from '@/src/core/pdf/font';
import { extractPdfModel } from '@/src/core/pdf/document-model';
import { createPdfLayoutTranslator } from '@/src/core/pdf/create-translator';
import { openPdfDocument, type OpenedPdfDocument, type PDFDocumentProxy } from '@/src/core/pdf/pdfjs';
import { translatePdfParagraphs } from '@/src/core/pdf/translate-paragraphs';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import {
  decodeBase64,
  describePdfError,
  isCancelled,
  triggerDownload,
} from '../lib/file-utils';
import type { PdfWorkspace, WorkspacePhase } from './workspace-types';

export function usePdfWorkspace(settings: Settings | null): PdfWorkspace {
  const [fileName, setFileName] = useState<string | null>(null);
  const [pdfDocument, setPdfDocument] = useState<PDFDocumentProxy | null>(null);
  const [model, setModel] = useState<PdfDocumentModel | null>(null);
  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [translations, setTranslations] = useState<Map<string, string>>(new Map());
  const [phase, setPhase] = useState<WorkspacePhase>('idle');
  const [progress, setProgress] = useState<PdfTaskProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const openedRef = useRef<OpenedPdfDocument | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const generationRef = useRef(0);

  const destroyCurrent = useCallback((): void => {
    const opened = openedRef.current;
    openedRef.current = null;
    if (opened) void opened.destroy().catch(() => undefined);
  }, []);

  useEffect(
    () => () => {
      generationRef.current += 1;
      abortRef.current?.abort();
      destroyCurrent();
    },
    [destroyCurrent],
  );

  const openBytes = useCallback(async (bytes: Uint8Array, name: string): Promise<void> => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    abortRef.current?.abort();
    abortRef.current = null;
    destroyCurrent();
    setError(null);
    setModel(null);
    setPdfDocument(null);
    setOriginalBytes(null);
    setTranslations(new Map());
    setFileName(name);
    setPhase('extracting');
    setProgress({ phase: 'extracting', completed: 0, total: 0, message: '正在加载 PDF' });
    try {
      const opened = await openPdfDocument(bytes);
      if (generation !== generationRef.current) {
        void opened.destroy().catch(() => undefined);
        return;
      }
      openedRef.current = opened;
      setPdfDocument(opened.document);
      const nextModel = await extractPdfModel(opened.document, (nextProgress) => {
        if (generation === generationRef.current) setProgress(nextProgress);
      });
      if (generation !== generationRef.current) return;
      setOriginalBytes(new Uint8Array(bytes));
      setModel(nextModel);
      setPhase('ready');
      setProgress(null);
    } catch (caught) {
      if (generation !== generationRef.current) return;
      destroyCurrent();
      setPdfDocument(null);
      setError(describePdfError(caught));
      setPhase('error');
      setProgress(null);
    }
  }, [destroyCurrent]);

  const openFile = useCallback(async (file: File): Promise<void> => {
    try {
      const buffer = await file.arrayBuffer();
      await openBytes(new Uint8Array(buffer), file.name || 'document.pdf');
    } catch (caught) {
      setError(describePdfError(caught));
      setPhase('error');
    }
  }, [openBytes]);

  const loadRemote = useCallback(async (url: string): Promise<void> => {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    abortRef.current?.abort();
    abortRef.current = null;
    destroyCurrent();
    setError(null);
    setModel(null);
    setPdfDocument(null);
    setOriginalBytes(null);
    setTranslations(new Map());
    setFileName(null);
    setPhase('fetching');
    setProgress({ phase: 'extracting', completed: 0, total: 0, message: '正在通过后台加载在线 PDF…' });
    try {
      const result = await sendRuntimeMessage('pdf/fetch', { url });
      if (generation !== generationRef.current) return;
      await openBytes(decodeBase64(result.base64), result.fileName);
    } catch (caught) {
      if (generation !== generationRef.current) return;
      setError(describePdfError(caught));
      setPhase('error');
      setProgress(null);
    }
  }, [destroyCurrent, openBytes]);

  const translate = useCallback(async (): Promise<void> => {
    if (!model || !originalBytes || !settings) return;
    const generation = generationRef.current;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setError(null);
    setPhase('translating');
    setProgress({ phase: 'translating', completed: 0, total: 0, message: '准备翻译 PDF 段落' });
    try {
      if (settings.pdf.layoutMode === 'service') {
        const service = createPdfLayoutTranslator(settings);
        await service.translateDocument(originalBytes, {
          from: settings.translation.sourceLang,
          to: settings.translation.targetLang,
          signal: controller.signal,
          onProgress: (nextProgress) => {
            if (generation === generationRef.current) setProgress(nextProgress);
          },
        });
        return;
      }
      const result = await translatePdfParagraphs(model.paragraphs, {
        from: settings.translation.sourceLang,
        to: settings.translation.targetLang,
        signal: controller.signal,
        onProgress: (nextProgress) => {
          if (generation === generationRef.current) setProgress(nextProgress);
        },
      });
      if (generation !== generationRef.current) return;
      setTranslations(result);
      setPhase('ready');
      setProgress(null);
    } catch (caught) {
      if (generation !== generationRef.current) return;
      setProgress(null);
      setPhase('ready');
      if (!isCancelled(caught)) setError(describePdfError(caught));
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  }, [model, originalBytes, settings]);

  const cancel = useCallback((): void => {
    abortRef.current?.abort();
  }, []);

  const exportPdf = useCallback(async (): Promise<string | null> => {
    if (!model || !originalBytes || !settings) return null;
    if (translations.size === 0) {
      setError('请先点击「翻译 PDF」，完成后再导出。');
      return null;
    }
    const generation = generationRef.current;
    setError(null);
    setPhase('exporting');
    setProgress({ phase: 'rendering', completed: 0, total: model.pages.length, message: '正在生成 PDF' });
    try {
      if (settings.pdf.layoutMode === 'service') {
        const service = createPdfLayoutTranslator(settings);
        await service.translateDocument(originalBytes, {
          from: settings.translation.sourceLang,
          to: settings.translation.targetLang,
          onProgress: (nextProgress) => {
            if (generation === generationRef.current) setProgress(nextProgress);
          },
        });
        return null;
      }
      const fontBytes = await loadBundledPdfFont();
      const output = await exportLocalPdf({
        originalBytes,
        model,
        translations,
        fontBytes,
        onProgress: (nextProgress) => {
          if (generation === generationRef.current) setProgress(nextProgress);
        },
      });
      if (generation !== generationRef.current) return null;
      const baseName = (fileName ?? 'document').replace(/\.pdf$/i, '') || 'document';
      // 下载文件始终是纯译文单语原位排版 PDF，不包含原始页面。
      const downloadName = `${baseName}-译文.pdf`;
      triggerDownload(new Blob([new Uint8Array(output)], { type: 'application/pdf' }), downloadName);
      setPhase('ready');
      setProgress(null);
      return downloadName;
    } catch (caught) {
      if (generation !== generationRef.current) return null;
      setError(describePdfError(caught));
      setPhase('ready');
      setProgress(null);
      return null;
    }
  }, [fileName, model, originalBytes, settings, translations]);

  return {
    fileName,
    pdfDocument,
    originalBytes,
    model,
    translations,
    phase,
    progress,
    error,
    openFile,
    loadRemote,
    translate,
    cancel,
    exportPdf,
    clearError: () => setError(null),
  };
}
