import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import { CircleAlert, X } from 'lucide-react';
import { findParagraphAtPoint } from '@/src/core/pdf/hit-test';
import { useSettingsStore } from '@/src/store/settings';
import { EmptyState } from './components/EmptyState';
import { OverlayView } from './components/OverlayView';
import { SideBySideView } from './components/SideBySideView';
import { ViewerToolbar, type PdfViewMode } from './components/ViewerToolbar';
import { usePdfWorkspace } from './hooks/usePdfWorkspace';
import { useTranslatedPreview } from './hooks/useTranslatedPreview';

export function App() {
  const settings = useSettingsStore((state) => state.settings);
  const hydrated = useSettingsStore((state) => state.hydrated);
  const settingsStatus = useSettingsStore((state) => state.status);
  const settingsError = useSettingsStore((state) => state.error);
  const hydrate = useSettingsStore((state) => state.hydrate);
  const [viewMode, setViewMode] = useState<PdfViewMode>('side-by-side');
  const [overlayVisible, setOverlayVisible] = useState(true);
  const [activeParagraphId, setActiveParagraphId] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const queryLoadedRef = useRef(false);

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  const workspace = usePdfWorkspace(hydrated ? settings : null);
  const {
    model,
    translations,
    openFile,
    loadRemote,
    translate,
    exportPdf,
  } = workspace;
  const translatedPreview = useTranslatedPreview(
    workspace.originalBytes,
    model,
    translations,
  );

  // Popup 接管在线 PDF：?url=<当前标签页 URL> 只加载一次。
  useEffect(() => {
    if (queryLoadedRef.current) return;
    queryLoadedRef.current = true;
    const url = new URLSearchParams(window.location.search).get('url');
    if (url) void loadRemote(url);
  }, [loadRemote]);

  useEffect(() => {
    setActiveParagraphId(null);
    setOverlayVisible(true);
  }, [model]);

  const pickFile = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleFileInput = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void openFile(file);
  };

  const handleSelectPoint = useCallback(
    (pageIndex: number, x: number, y: number): void => {
      if (!model) return;
      const paragraph = findParagraphAtPoint(model, pageIndex, x, y);
      if (paragraph) setActiveParagraphId(paragraph.id);
    },
    [model],
  );

  const handleDragEnter = (event: DragEvent<HTMLDivElement>): void => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    setDragging(true);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>): void => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  };

  const handleDragLeave = (event: DragEvent<HTMLDivElement>): void => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setDragging(false);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void openFile(file);
  };

  const error = workspace.error ?? (settingsStatus === 'error' ? settingsError : null);

  return (
    <div
      className="flex h-screen flex-col overflow-hidden bg-[#f5f5f2] text-slate-900"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        data-pdf-file-input="true"
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={handleFileInput}
      />
      <ViewerToolbar
        fileName={workspace.fileName}
        pageCount={model?.pageCount ?? 0}
        hasModel={Boolean(model)}
        hasTranslations={translations.size > 0}
        phase={workspace.phase}
        progress={workspace.progress}
        viewMode={viewMode}
        overlayVisible={overlayVisible}
        onViewModeChange={setViewMode}
        onToggleOverlay={() => setOverlayVisible((visible) => !visible)}
        onPickFile={pickFile}
        onTranslate={() => {
          void translate();
        }}
        onCancel={workspace.cancel}
        onExport={() => {
          void exportPdf();
        }}
      />

      {error ? (
        <div
          role="alert"
          data-pdf-error="true"
          className="flex shrink-0 items-start gap-2 border-b border-red-100 bg-red-50 px-4 py-2.5 text-[11.5px] leading-5 text-red-700"
        >
          <CircleAlert size={14} className="mt-0.5 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <button
            type="button"
            aria-label="关闭错误提示"
            onClick={() => workspace.clearError()}
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-red-400 hover:bg-red-100 hover:text-red-600"
          >
            <X size={13} />
          </button>
        </div>
      ) : null}

      <main className="relative min-h-0 flex-1">
        {!model ? (
          <EmptyState
            phase={workspace.phase}
            onPickFile={pickFile}
            onLoadRemote={(url) => {
              void loadRemote(url);
            }}
          />
        ) : viewMode === 'side-by-side' ? (
          <SideBySideView
            pdfDocument={workspace.pdfDocument}
            translatedPdfDocument={translatedPreview.document}
            previewPhase={translatedPreview.phase}
            previewError={translatedPreview.error}
            model={model}
            translations={translations}
            activeParagraphId={activeParagraphId}
            onSelectParagraph={setActiveParagraphId}
            onSelectPoint={handleSelectPoint}
          />
        ) : (
          <OverlayView
            pdfDocument={workspace.pdfDocument}
            model={model}
            translations={translations}
            activeParagraphId={activeParagraphId}
            showOverlay={overlayVisible}
            onSelectParagraph={setActiveParagraphId}
            onSelectPoint={handleSelectPoint}
          />
        )}

        {dragging ? (
          <div className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center bg-indigo-950/30 p-6 backdrop-blur-[2px]">
            <div className="rounded-2xl border border-white/50 bg-white/95 px-7 py-5 text-center shadow-float">
              <div className="text-[14px] font-semibold text-slate-800">松开鼠标以打开 PDF</div>
              <div className="mt-1 text-[11px] text-slate-500">文件只在本机浏览器中读取</div>
            </div>
          </div>
        ) : null}
      </main>
    </div>
  );
}
