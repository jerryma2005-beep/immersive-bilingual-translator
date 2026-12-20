import { Globe2, MousePointerBan } from 'lucide-react';
import { Switch } from '@/src/components/ui/Switch';
import { cn } from '@/src/utils/cn';

interface SiteToggleCardProps {
  hostname: string | null;
  supported: boolean;
  loadingTab: boolean;
  checked: boolean;
  busy: boolean;
  onCheckedChange: (checked: boolean) => void;
}

export function SiteToggleCard({
  hostname,
  supported,
  loadingTab,
  checked,
  busy,
  onCheckedChange,
}: SiteToggleCardProps) {
  const title = loadingTab
    ? '正在识别当前网站…'
    : supported && hostname
      ? hostname
      : '当前页面不可翻译';
  const hint = loadingTab
    ? '请稍候'
    : supported
      ? checked
        ? '已在此网站启用翻译'
        : '已在此网站关闭翻译'
      : '仅支持普通 http / https 网页';

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            className={cn(
              'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
              supported && !loadingTab
                ? 'bg-indigo-50 text-indigo-600 ring-indigo-100'
                : 'bg-slate-50 text-slate-400 ring-slate-200/70',
            )}
          >
            {supported || loadingTab ? <Globe2 size={18} /> : <MousePointerBan size={18} />}
          </span>
          <div className="min-w-0">
            <div className="truncate font-mono text-[13px] font-semibold text-slate-900" title={hostname ?? undefined}>
              {title}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-slate-400">{hint}</div>
          </div>
        </div>
        <Switch
          checked={checked}
          disabled={!supported || loadingTab || busy}
          ariaLabel="在当前网站启用翻译"
          onCheckedChange={onCheckedChange}
        />
      </div>
    </section>
  );
}
