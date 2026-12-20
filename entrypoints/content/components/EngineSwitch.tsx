import { BrainCircuit, Earth, Grid2x2, type LucideIcon } from 'lucide-react';
import { ENGINE_OPTIONS } from '@/src/config/options';
import type { EngineId } from '@/src/types';
import { cn } from '@/src/utils/cn';

const ICONS: Record<EngineId, LucideIcon> = {
  google: Earth,
  microsoft: Grid2x2,
  deepseek: BrainCircuit,
};

interface EngineSwitchProps {
  value: EngineId;
  disabled?: boolean;
  onChange: (engine: EngineId) => void;
}

export function EngineSwitch({ value, disabled = false, onChange }: EngineSwitchProps) {
  return (
    <div
      className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100/90 p-1"
      role="radiogroup"
      aria-label="切换翻译引擎"
    >
      {ENGINE_OPTIONS.map((option) => {
        const Icon = ICONS[option.id];
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              'flex h-8 items-center justify-center gap-1.5 rounded-lg text-[11px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60',
              selected
                ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-900/5'
                : 'text-slate-500 hover:text-slate-800',
            )}
          >
            <Icon size={13} className={selected ? 'text-indigo-500' : 'text-slate-400'} />
            {option.shortName}
          </button>
        );
      })}
    </div>
  );
}
