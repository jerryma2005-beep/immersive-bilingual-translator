import { useState } from 'react';
import { FileUp, Link2, LoaderCircle } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { TextInput } from '@/src/components/ui/Inputs';
import type { WorkspacePhase } from '../hooks/workspace-types';

interface EmptyStateProps {
  phase: WorkspacePhase;
  onPickFile: () => void;
  onLoadRemote: (url: string) => void;
}

export function EmptyState({ phase, onPickFile, onLoadRemote }: EmptyStateProps) {
  const [url, setUrl] = useState('');
  const busy = phase === 'fetching' || phase === 'extracting';

  return (
    <div className="flex h-full items-center justify-center overflow-y-auto bg-[#f5f5f2] px-4 py-8">
      <div className="w-full max-w-[640px]">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-card md:p-8">
          <div className="mb-5">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-indigo-500">
              PDF Reader · Stage 4
            </div>
            <h1 className="mt-2 text-[24px] font-semibold tracking-tight text-slate-900">
              打开一份 PDF，开始双语对照阅读
            </h1>
            <p className="mt-2 text-[13px] leading-6 text-slate-500">
              支持拖入本地 PDF 文件，或从 Popup 一键接管当前在线 PDF。全程在浏览器本地提取与排版，
              翻译请求由 Background 统一发送。
            </p>
          </div>

          <div
            data-pdf-dropzone="true"
            className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-indigo-200 bg-indigo-50/40 px-5 py-8 text-center"
          >
            {busy ? (
              <>
                <LoaderCircle size={26} className="animate-spin text-indigo-500" />
                <div className="mt-3 text-[13px] font-medium text-slate-700">正在读取 PDF…</div>
                <div className="mt-1 text-[11.5px] text-slate-400">请稍候</div>
              </>
            ) : (
              <>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-indigo-500 shadow-sm">
                  <FileUp size={22} />
                </div>
                <div className="mt-3 text-[13px] font-medium text-slate-700">把 PDF 文件拖到这里</div>
                <div className="mt-1 text-[11.5px] text-slate-400">或选择本地文件，不会上传到任何服务器</div>
                <Button variant="primary" size="sm" className="mt-4" onClick={onPickFile}>
                  选择 PDF 文件
                </Button>
              </>
            )}
          </div>

          <form
            className="mt-5 flex flex-col gap-2.5 sm:flex-row"
            onSubmit={(event) => {
              event.preventDefault();
              const target = url.trim();
              if (target) onLoadRemote(target);
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Link2
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <TextInput
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="或粘贴在线 PDF 地址：https://…/paper.pdf"
                aria-label="在线 PDF 地址"
                className="pl-9"
                disabled={busy}
              />
            </div>
            <Button type="submit" variant="secondary" disabled={busy || !url.trim()}>
              加载在线 PDF
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center gap-2 text-[10.5px] text-slate-400">
            <span className="rounded-full bg-slate-100 px-2 py-1">PDF.js 文本提取</span>
            <span className="rounded-full bg-slate-100 px-2 py-1">段落/双栏重排</span>
            <span className="rounded-full bg-slate-100 px-2 py-1">公式锁定</span>
            <span className="rounded-full bg-slate-100 px-2 py-1">本地 PDF 导出</span>
          </div>
        </div>
      </div>
    </div>
  );
}
