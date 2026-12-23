import { Hand } from 'lucide-react';

interface ManualTranslationNoticeProps {
  shortcut: string;
}

/** Popup 顶部提示：网页翻译默认关闭且不保存站点规则，由用户在页面上手动开启当前页面。 */
export function ManualTranslationNotice({ shortcut }: ManualTranslationNoticeProps) {
  return (
    <section
      data-popup-manual-translation=""
      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card"
    >
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-inset ring-indigo-100">
          <Hand size={18} />
        </span>
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-slate-900">网页翻译默认关闭</div>
          <p className="mt-0.5 text-[11px] leading-4 text-slate-500">
            访问网页时不会自动翻译。需要时点击页面右下角悬浮球，打开「双语翻译」开关（或按
            <kbd className="mx-1 rounded border border-slate-200 bg-slate-50 px-1 font-mono text-[10px]">
              {shortcut}
            </kbd>
            ）。翻译仅对当前页面本次访问有效，不记录网站名单。
          </p>
        </div>
      </div>
    </section>
  );
}
