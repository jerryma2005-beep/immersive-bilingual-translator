import { useEffect, useState } from 'react';
import { CircleAlert, Languages, LoaderCircle, RotateCcw } from 'lucide-react';
import type { PageTranslationState } from '@/src/types';
import { getErrorMessage } from '@/src/utils/errors';
import { sendTabMessage } from '@/src/utils/messaging';
import { cn } from '@/src/utils/cn';

interface PageTranslationCardProps {
  tabId: number | null;
  hostname: string | null;
  supported: boolean;
  loadingTab: boolean;
}

/** Popup 的「翻译当前页 / 恢复原文」按钮：只操作内容脚本内存会话，不写入任何站点名单。 */
export function PageTranslationCard({
  tabId,
  hostname,
  supported,
  loadingTab,
}: PageTranslationCardProps) {
  const [state, setState] = useState<PageTranslationState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    setState(null);
    setError(null);
    if (!supported || loadingTab || tabId === null) return;
    let cancelled = false;
    let timer: number | null = null;
    const poll = async () => {
      try {
        const next = await sendTabMessage(tabId, 'translation/get-page-state', null);
        if (!cancelled) {
          setState(next);
          setError(null);
        }
      } catch (pollError) {
        if (!cancelled) setError(getErrorMessage(pollError));
      }
    };
    void poll();
    timer = window.setInterval(() => {
      void poll();
    }, 1000);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [tabId, supported, loadingTab]);

  const toggle = () => {
    if (tabId === null || pending || !state) return;
    setPending(true);
    void sendTabMessage(tabId, 'translation/set-page-enabled', { enabled: !state.enabled })
      .then((next) => {
        setState(next);
        setError(null);
      })
      .catch((toggleError) => {
        setError(getErrorMessage(toggleError));
      })
      .finally(() => {
        setPending(false);
      });
  };

  const enabled = state?.enabled ?? false;
  const status = !supported || loadingTab
    ? '仅普通 http/https 网页支持手动开启当前页翻译'
    : !state && error
      ? '无法读取当前页面状态，请刷新网页后重试'
      : !state
        ? '正在读取当前页面状态…'
        : state.error
          ? `翻译出错：${state.error}`
          : !enabled
            ? '默认关闭 · 不记录网站名单，刷新页面后需重新手动开启'
            : state.loading > 0
              ? `正在翻译当前页（已完成 ${state.completed} 段）…`
              : state.completed > 0
                ? `已翻译 ${state.completed} 段${state.failed > 0 ? `，${state.failed} 段失败` : ''}`
                : '已开启 · 等待可视区域内容';

  return (
    <section
      data-popup-page-translation=""
      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
            <Languages size={15} />
          </span>
          <h2 className="text-[12.5px] font-semibold text-slate-800">网页翻译</h2>
        </div>
        <span className="text-[10.5px] text-slate-400">仅当前页面 · 不记录网站</span>
      </div>
      <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
        <div
          className="truncate font-mono text-[11px] font-medium text-slate-700"
          title={hostname ?? undefined}
        >
          {supported && hostname ? hostname : loadingTab ? '正在识别当前页面…' : '当前页面不可翻译'}
        </div>
        <p
          className={cn(
            'mt-1 line-clamp-2 text-[10.5px] leading-4',
            state?.error || (!state && error) ? 'text-red-500' : 'text-slate-500',
          )}
        >
          {status}
        </p>
        {!state && error ? (
          <p className="mt-1 flex items-start gap-1 text-[10px] leading-4 text-red-500">
            <CircleAlert size={11} className="mt-0.5 shrink-0" />
            <span className="line-clamp-2">{error}</span>
          </p>
        ) : null}
        <button
          type="button"
          data-popup-page-toggle=""
          disabled={!supported || loadingTab || tabId === null || pending || !state}
          onClick={toggle}
          className={cn(
            'mt-2.5 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-50',
            enabled
              ? 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              : 'bg-indigo-600 text-white hover:bg-indigo-500',
          )}
        >
          {pending ? (
            <LoaderCircle size={14} className="animate-spin" />
          ) : enabled ? (
            <RotateCcw size={14} />
          ) : (
            <Languages size={14} />
          )}
          {pending ? '处理中…' : enabled ? '恢复原文' : '翻译当前页'}
        </button>
      </div>
    </section>
  );
}
