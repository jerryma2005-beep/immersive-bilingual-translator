import { AlignLeft, Columns2, type LucideIcon } from 'lucide-react';
import type { DisplayMode } from '@/src/types';
import { cn } from '@/src/utils/cn';

const MODES: readonly { id: DisplayMode; label: string; icon: LucideIcon }[] = [
  { id: 'bilingual', label: '双语对照', icon: Columns2 },
  { id: 'translated', label: '仅译文', icon: AlignLeft },
];

interface DisplayModePickerProps {
  value: DisplayMode;
  disabled?: boolean;
  onChange: (mode: DisplayMode) => void;
}

export function DisplayModePicker({
  value,
  disabled = false,
  onChange,
}: DisplayModePickerProps) {
  return (
    <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="显示模式">
      {MODES.map((mode) => {
        const Icon = mode.icon;
        const selected = mode.id === value;
        return (
          <button
            key={mode.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(mode.id)}
            className={cn(
              'flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60',
              selected
                ? 'border-indigo-300 bg-indigo-50/60 text-indigo-800 shadow-[0_0_0_3px_rgba(99,102,241,0.08)]'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50',
            )}
          >
            <Icon size={16} className={selected ? 'text-indigo-600' : 'text-slate-400'} />
            <span className="text-[12.5px] font-medium">{mode.label}</span>
          </button>
        );
      })}
    </div>
  );
}
