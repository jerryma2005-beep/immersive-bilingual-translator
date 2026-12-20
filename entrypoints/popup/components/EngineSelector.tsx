import { BrainCircuit, Earth, Grid2x2, type LucideIcon } from 'lucide-react';
import { ENGINE_OPTIONS } from '@/src/config/options';
import type { EngineId } from '@/src/types';
import { cn } from '@/src/utils/cn';

const ICONS: Record<EngineId, LucideIcon> = {
  google: Earth,
  microsoft: Grid2x2,
  deepseek: BrainCircuit,
};

const ICON_TONE: Record<EngineId, string> = {
  google: 'bg-sky-50 text-sky-600',
  microsoft: 'bg-teal-50 text-teal-600',
  deepseek: 'bg-indigo-50 text-indigo-600',
};

interface EngineSelectorProps {
  value: EngineId;
  disabled?: boolean;
  onChange: (engine: EngineId) => void;
}

export function EngineSelector({ value, disabled = false, onChange }: EngineSelectorProps) {
  return (
    <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="翻译引擎">
      {ENGINE_OPTIONS.map((option) => {
        const Icon = ICONS[option.id];
        const selected = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.name}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              'flex flex-col items-center rounded-xl border px-1.5 py-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60',
              selected
                ? 'border-indigo-300 bg-indigo-50/60 shadow-[0_0_0_3px_rgba(99,102,241,0.08)]'
                : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
            )}
          >
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-lg',
                ICON_TONE[option.id],
              )}
            >
              <Icon size={14} />
            </span>
            <span className="mt-1 text-[11.5px] font-semibold leading-4 text-slate-800">
              {option.shortName}
            </span>
          </button>
        );
      })}
    </div>
  );
}
