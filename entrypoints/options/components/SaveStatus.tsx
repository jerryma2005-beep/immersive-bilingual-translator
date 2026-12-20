import { CheckCircle2, LoaderCircle, TriangleAlert } from 'lucide-react';
import { useSettingsStore } from '@/src/store/settings';

export function SaveStatus() {
  const status = useSettingsStore((state) => state.status);
  const error = useSettingsStore((state) => state.error);

  if (status === 'error') {
    return (
      <span
        role="status"
        title={error ?? '保存失败'}
        className="inline-flex max-w-[260px] items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-600 ring-1 ring-red-100"
      >
        <TriangleAlert size={12} className="shrink-0" />
        <span className="truncate">保存失败，{error ?? '请重试'}</span>
      </span>
    );
  }

  const busy = status === 'saving' || status === 'loading';
  const label =
    status === 'loading'
      ? '读取配置…'
      : status === 'saving'
        ? '保存中…'
        : status === 'saved'
          ? '已自动保存'
          : '自动保存';
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200"
    >
      {busy ? (
        <LoaderCircle size={12} className="animate-spin text-indigo-500" />
      ) : (
        <CheckCircle2 size={12} className="text-emerald-500" />
      )}
      {label}
    </span>
  );
}
