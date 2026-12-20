import {
  CircleAlert,
  Image,
  Images,
  Info,
  LoaderCircle,
  Maximize2,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { BrandMark } from '@/src/components/BrandMark';
import { Switch } from '@/src/components/ui/Switch';
import type { TranslationProgress } from '@/src/core/dom/controller-types';
import type { EngineId } from '@/src/types';
import { cn } from '@/src/utils/cn';
import { EngineSwitch } from './EngineSwitch';

interface ControlPanelProps {
  hostname: string;
  siteAllowed: boolean;
  translationOn: boolean;
  paused: boolean;
  fullPage: boolean;
  engine: EngineId;
  mangaMode: boolean;
  busy: boolean;
  progress: TranslationProgress;
  error: string | null;
  panelStyle: CSSProperties;
  onClose: () => void;
  onTranslationChange: (on: boolean) => void;
  onTogglePause: () => void;
  onToggleFullPage: () => void;
  onEngineChange: (engine: EngineId) => void;
  onMangaModeChange: (on: boolean) => void;
  onTranslateImages: () => void;
}

export function ControlPanel({
  hostname,
  siteAllowed,
  translationOn,
  paused,
  fullPage,
  engine,
  mangaMode,
  busy,
  progress,
  error,
  panelStyle,
  onClose,
  onTranslationChange,
  onTogglePause,
  onToggleFullPage,
  onEngineChange,
  onMangaModeChange,
  onTranslateImages,
}: ControlPanelProps) {
  const runtimeLabel = paused
    ? '翻译已暂停'
    : progress.error
      ? `${progress.failed > 0 ? `${progress.failed} 段失败` : '翻译失败'}`
      : progress.loading > 0
        ? `正在请求译文（已完成 ${progress.completed} 段）…`
        : progress.completed > 0
          ? `已翻译 ${progress.completed} 段`
          : '等待可视区域内容';
  const statusText = !siteAllowed
    ? '此站点已在网站规则中停用'
    : paused
      ? '已暂停本页翻译'
      : progress.error
        ? '翻译出错，查看下方详情'
      : translationOn
        ? progress.loading > 0
          ? `${fullPage ? '正在翻译整页' : '正在翻译当前视口'} · 已完成 ${progress.completed} 段`
          : fullPage
            ? `整页强制模式 · 已翻译 ${progress.completed} 段`
            : progress.completed > 0
              ? `双语模式 · 已翻译 ${progress.completed} 段`
              : '双语模式 · 随滚动自动翻译'
        : '原文模式 · 点击切换回双语';

  return (
    <div
      role="dialog"
      aria-label="沉浸式翻译控制面板"
      style={{ maxWidth: 'calc(100vw - 2.5rem)', ...panelStyle }}
      className="my-immersive-font pointer-events-auto fixed z-[2147483647] w-[318px] overflow-hidden rounded-2xl border border-white/70 bg-white/95 text-slate-900 shadow-float backdrop-blur-xl"
    >
      <div className="relative overflow-hidden bg-[#0e1320] px-4 pb-4 pt-3.5 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 -top-16 h-36 w-36 rounded-full bg-indigo-500/35 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-10 h-24 w-24 rounded-full bg-teal-400/20 blur-3xl"
        />
        <div className="relative flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark size="sm" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold tracking-tight">沉浸式双语翻译</div>
              <div
                className="mt-0.5 max-w-[190px] truncate font-mono text-[10px] text-slate-400"
                title={hostname}
              >
                {hostname}
              </div>
            </div>
          </div>
          <button
            type="button"
            aria-label="收起翻译面板"
            onClick={onClose}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      <div className="space-y-3 p-3.5">
        <section className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-semibold text-slate-800">双语翻译</div>
              <div className="mt-0.5 text-[10.5px] leading-4 text-slate-400">{statusText}</div>
            </div>
            <Switch
              checked={siteAllowed && translationOn && !paused}
              disabled={!siteAllowed}
              ariaLabel="切换双语或原文"
              onCheckedChange={onTranslationChange}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-200/70 pt-2.5">
            <span className="flex items-center gap-1.5 text-[10.5px] text-slate-500">
              {paused ? <Play size={11} /> : <Pause size={11} />}
              {runtimeLabel}
            </span>
            <button
              type="button"
              disabled={!siteAllowed}
              onClick={onTogglePause}
              className="rounded-md px-2 py-1 text-[10.5px] font-medium text-indigo-600 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {paused ? '继续翻译' : '暂停翻译'}
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 bg-white/70 px-2.5 py-1.5">
            <span className="flex min-w-0 items-center gap-1.5 text-[10.5px] text-slate-500">
              <Maximize2 size={11} className="shrink-0" />
              <span className="truncate">{fullPage ? '整页强制模式' : '视口懒加载'}</span>
            </span>
            <button
              type="button"
              aria-pressed={fullPage}
              disabled={!siteAllowed}
              onClick={onToggleFullPage}
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-indigo-600 transition-colors hover:bg-indigo-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {fullPage ? '恢复视口懒加载' : '翻译整页'}
            </button>
          </div>
        </section>

        <section>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10.5px] font-medium text-slate-500">翻译引擎</span>
            <span className="flex items-center gap-1 text-[10px] text-slate-400">
              {busy ? <LoaderCircle size={10} className="animate-spin" /> : null}
              {busy ? '保存中…' : '即改即存'}
            </span>
          </div>
          <EngineSwitch value={engine} disabled={busy} onChange={onEngineChange} />
        </section>

        <section>
          <div className="mb-1.5 text-[10.5px] font-medium text-slate-500">图片与漫画</div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onTranslateImages}
              className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30"
            >
              <Image size={14} />
              翻译本页图片
            </button>
            <button
              type="button"
              aria-pressed={mangaMode}
              onClick={() => onMangaModeChange(!mangaMode)}
              className={cn(
                'flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/30',
                mangaMode
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              <Images size={14} />
              漫画模式
            </button>
          </div>
        </section>

        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 px-2.5 py-2 text-[10.5px] leading-4 text-red-600"
          >
            <CircleAlert size={12} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex items-start gap-1.5 border-t border-slate-100 pt-2.5 text-[10px] leading-4 text-slate-400">
          <Info size={11} className="mt-0.5 shrink-0 text-indigo-400" />
          <span>按住设置中的修饰键悬停段落可单段翻译；YouTube 双语字幕、网页图片与漫画翻译均已支持。</span>
        </div>
      </div>
    </div>
  );
}
