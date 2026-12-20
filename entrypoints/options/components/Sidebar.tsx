import { RotateCcw, ShieldCheck } from 'lucide-react';
import { browser } from 'wxt/browser';
import { BrandMark } from '@/src/components/BrandMark';
import { useSettingsStore } from '@/src/store/settings';
import { cn } from '@/src/utils/cn';
import { SECTION_META, type SectionId } from '../sections';

interface SidebarProps {
  active: SectionId;
  onSelect: (section: SectionId) => void;
}

export function Sidebar({ active, onSelect }: SidebarProps) {
  const reset = useSettingsStore((state) => state.reset);
  const saving = useSettingsStore((state) => state.status === 'saving');
  const version = browser.runtime.getManifest().version;

  const handleReset = () => {
    if (!window.confirm('确定恢复全部默认设置吗？已填写的 API Key、网站规则与样式都会被清空。')) {
      return;
    }
    void reset();
  };

  return (
    <aside className="sticky top-0 hidden h-screen w-[264px] shrink-0 flex-col overflow-y-auto bg-[#0e1320] px-5 py-7 text-slate-300 lg:flex">
      <div className="flex items-center gap-3 px-2">
        <BrandMark size="md" />
        <div>
          <div className="text-[15px] font-semibold tracking-tight text-white">沉浸式翻译</div>
          <div className="mt-0.5 text-[10px] font-medium tracking-[0.16em] text-slate-500">
            IMMERSIVE BILINGUAL
          </div>
        </div>
      </div>

      <div className="mt-10 px-3 text-[10.5px] font-medium uppercase tracking-[0.18em] text-slate-600">
        设置中心
      </div>
      <nav className="mt-3 space-y-1.5" aria-label="设置分区">
        {SECTION_META.map((section) => {
          const Icon = section.icon;
          const selected = section.id === active;
          return (
            <button
              key={section.id}
              type="button"
              onClick={() => onSelect(section.id)}
              aria-current={selected ? 'page' : undefined}
              className={cn(
                'group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/60',
                selected
                  ? 'bg-white/[0.08] text-white ring-1 ring-white/[0.06]'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200',
              )}
            >
              <span
                className={cn(
                  'flex h-7 w-7 items-center justify-center rounded-lg transition-colors',
                  selected
                    ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/25'
                    : 'bg-white/[0.04] text-slate-500 group-hover:text-slate-300',
                )}
              >
                <Icon size={15} strokeWidth={2} />
              </span>
              {section.label}
            </button>
          );
        })}
      </nav>

      <div className="mt-auto space-y-4 pt-8">
        <div className="rounded-2xl border border-white/[0.07] bg-white/[0.035] p-4">
          <div className="flex items-center gap-2 text-xs font-medium text-white">
            <ShieldCheck size={15} className="text-emerald-400" />
            本地优先 · 隐私自持
          </div>
          <p className="mt-2 text-[11px] leading-5 text-slate-500">
            配置与 API Key 仅保存于本机 chrome.storage.local；无账号、无统计、无上报。
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={saving}
          className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[11.5px] text-slate-500 transition-colors hover:bg-white/[0.04] hover:text-slate-300 disabled:opacity-50"
        >
          <RotateCcw size={13} />
          恢复默认设置
        </button>
        <div className="flex items-center justify-between px-1 text-[10.5px] text-slate-600">
          <span>网页双语 · 本地自用</span>
          <span>v{version}</span>
        </div>
      </div>
    </aside>
  );
}
