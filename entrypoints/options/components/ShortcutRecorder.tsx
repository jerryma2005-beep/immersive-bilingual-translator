import { Keyboard } from 'lucide-react';
import { useState } from 'react';
import type { KeyboardEvent } from 'react';
import { cn } from '@/src/utils/cn';
import { formatShortcutFromEvent } from '@/src/utils/shortcut';

interface ShortcutRecorderProps {
  id?: string;
  value: string;
  onChange: (next: string) => void;
  /** true：只录制单个修饰键（用于“按住修饰键 + 悬停”）。 */
  modifierOnly?: boolean;
}

export function ShortcutRecorder({
  id,
  value,
  onChange,
  modifierOnly = false,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') {
      setRecording(false);
      return;
    }
    const next = formatShortcutFromEvent(event, modifierOnly);
    if (!next) return;
    onChange(next);
    setRecording(false);
    event.currentTarget.blur();
  };

  return (
    <button
      id={id}
      type="button"
      aria-label={`录制快捷键，当前为 ${value}`}
      onClick={() => setRecording(true)}
      onBlur={() => setRecording(false)}
      onKeyDown={handleKeyDown}
      className={cn(
        'inline-flex h-9 min-w-[190px] items-center justify-center gap-2 rounded-xl border px-3 font-mono text-[12px] font-medium transition-all focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-500/10',
        recording
          ? 'border-indigo-400 bg-indigo-50 text-indigo-700 ring-4 ring-indigo-500/10'
          : 'border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50',
      )}
    >
      <Keyboard
        size={14}
        className={recording ? 'animate-pulse text-indigo-500' : 'text-slate-400'}
      />
      {recording ? '请按下快捷键…（Esc 取消）' : value}
    </button>
  );
}
