import { BrainCircuit, Check, Earth, Grid2x2, type LucideIcon } from 'lucide-react';
import type { EngineOption } from '@/src/config/options';
import type { EngineId } from '@/src/types';
import { cn } from '@/src/utils/cn';

const ENGINE_ICONS: Record<EngineId, LucideIcon> = {
  google: Earth,
  microsoft: Grid2x2,
  deepseek: BrainCircuit,
};

const ICON_ACCENTS: Record<EngineId, string> = {
  google: 'from-sky-400 to-blue-600 shadow-blue-500/20',
  microsoft: 'from-teal-400 to-cyan-600 shadow-cyan-500/20',
  deepseek: 'from-indigo-500 to-violet-600 shadow-indigo-500/20',
};

interface EnginePickerCardProps {
  option: EngineOption;
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

export function EnginePickerCard({
  option,
  selected,
  disabled = false,
  onSelect,
}: EnginePickerCardProps) {
  const Icon = ENGINE_ICONS[option.id];
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        'group relative flex h-full flex-col rounded-2xl border p-4 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60',
        selected
          ? 'border-indigo-300 bg-indigo-50/50 shadow-[0_0_0_4px_rgba(99,102,241,0.07)]'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
      )}
    >
      <div className="flex items-start justify-between">
        <span
          className={cn(
            'flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-lg',
            ICON_ACCENTS[option.id],
          )}
        >
          <Icon size={19} strokeWidth={2} />
        </span>
        <span
          className={cn(
            'flex h-5 w-5 items-center justify-center rounded-full border transition-colors',
            selected
              ? 'border-indigo-600 bg-indigo-600 text-white'
              : 'border-slate-200 bg-white text-transparent group-hover:border-slate-300',
          )}
        >
          <Check size={12} strokeWidth={3} />
        </span>
      </div>
      <div className="mt-4 text-sm font-semibold text-slate-900">{option.name}</div>
      <p className="mt-1 flex-1 text-[12px] leading-5 text-slate-500">{option.description}</p>
      <div className="mt-4 flex items-center justify-between">
        <span className="rounded-md bg-white px-2 py-1 text-[10.5px] font-medium text-slate-500 ring-1 ring-slate-200/80">
          {option.badge}
        </span>
        {selected ? (
          <span className="text-[11px] font-medium text-indigo-600">当前内核</span>
        ) : (
          <span className="text-[11px] text-slate-400 group-hover:text-slate-500">设为默认</span>
        )}
      </div>
    </button>
  );
}
