import {
  Download,
  Eye,
  EyeOff,
  FileText,
  FolderOpen,
  Languages,
} from 'lucide-react';
import { BrandMark } from '@/src/components/BrandMark';
import { Button } from '@/src/components/ui/Button';
import { SegmentedControl } from '@/src/components/ui/SegmentedControl';
import type { PdfTaskProgress } from '@/src/types/pdf';
import { cn } from '@/src/utils/cn';
import type { WorkspacePhase } from '../hooks/workspace-types';

export type PdfViewMode = 'side-by-side' | 'overlay';

interface ViewerToolbarProps {
  fileName: string | null;
  pageCount: number;
  hasModel: boolean;
  hasTranslations: boolean;
  phase: WorkspacePhase;
  progress: PdfTaskProgress | null;
  viewMode: PdfViewMode;
  overlayVisible: boolean;
  onViewModeChange: (mode: PdfViewMode) => void;
  onToggleOverlay: () => void;
  onPickFile: () => void;
  onTranslate: () => void;
  onCancel: () => void;
  onExport: () => void;
}

export function ViewerToolbar({
  fileName,
  pageCount,
  hasModel,
  hasTranslations,
  phase,
  progress,
  viewMode,
  overlayVisible,
  onViewModeChange,
  onToggleOverlay,
  onPickFile,
  onTranslate,
  onCancel,
  onExport,
}: ViewerToolbarProps) {
  const busy = phase === 'fetching' || phase === 'extracting' || phase === 'exporting';
  const translating = phase === 'translating';
  const showProgress = busy || translating || progress !== null;
  const percent = progress && progress.total > 0
    ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
    : null;

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark size="sm" />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[13px] font-semibold tracking-tight text-slate-900">
              PDF 双语阅读器
              {pageCount > 0 ? (
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                  {pageCount} 页
                </span>
              ) : null}
            </div>
            <div className="max-w-[260px] truncate text-[10.5px] text-slate-400" title={fileName ?? undefined}>
              {fileName ?? '尚未打开文件'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasModel ? (
            <SegmentedControl
              value={viewMode}
              options={[
                { value: 'side-by-side', label: '左右对照' },
                { value: 'overlay', label: '原位叠加' },
              ]}
              onChange={onViewModeChange}
              ariaLabel="PDF 阅读视图"
              size="sm"
            />
          ) : null}
          {hasModel && viewMode === 'overlay' ? (
            <Button
              size="sm"
              variant={overlayVisible ? 'primary' : 'secondary'}
              aria-pressed={overlayVisible}
              onClick={onToggleOverlay}
            >
              {overlayVisible ? <Eye size={13} /> : <EyeOff size={13} />}
              {overlayVisible ? '隐藏译文' : '显示译文'}
            </Button>
          ) : null}
          <Button size="sm" variant="secondary" onClick={onPickFile} disabled={busy || translating}>
            <FolderOpen size={13} />
            打开 PDF
          </Button>
          {translating ? (
            <Button size="sm" variant="secondary" onClick={onCancel}>
              取消翻译
            </Button>
          ) : (
            <Button
              size="sm"
              variant="primary"
              onClick={onTranslate}
              disabled={!hasModel || busy}
              title={hasModel ? undefined : '请先打开一份 PDF'}
            >
              <Languages size={13} />
              {hasTranslations ? '重新翻译' : '翻译 PDF'}
            </Button>
          )}
          <Button
            size="sm"
            variant="secondary"
            onClick={onExport}
            disabled={!hasModel || busy || translating || !hasTranslations}
            loading={phase === 'exporting'}
            title={hasTranslations ? undefined : '请先完成 PDF 翻译'}
          >
            <Download size={13} />
            下载译文 PDF
          </Button>
        </div>
      </div>

      {showProgress ? (
        <div className="border-t border-slate-100 px-4 py-2" data-pdf-progress>
          <div className="flex items-center justify-between gap-3 text-[10.5px] text-slate-500">
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <FileText size={11} className="shrink-0 text-indigo-400" />
              {progress?.message ?? (phase === 'exporting' ? '正在导出 PDF…' : '处理中…')}
            </span>
            <span className="shrink-0 font-mono text-[10px] text-slate-400">
              {progress && progress.total > 0 ? `${progress.completed}/${progress.total}` : ''}
              {percent !== null ? ` · ${percent}%` : ''}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn(
                'h-full rounded-full bg-indigo-500 transition-[width] duration-300',
                percent === null && 'w-1/3 animate-pulse',
              )}
              style={percent !== null ? { width: `${percent}%` } : undefined}
            />
          </div>
        </div>
      ) : null}
    </header>
  );
}
