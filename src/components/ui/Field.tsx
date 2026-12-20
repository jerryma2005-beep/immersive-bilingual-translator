import type { ReactNode } from 'react';
import { cn } from '@/src/utils/cn';

interface FieldProps {
  label: string;
  hint?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  className?: string;
}

export function Field({ label, hint, htmlFor, children, className }: FieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={htmlFor}
        className="block text-[12.5px] font-medium text-slate-700"
      >
        {label}
      </label>
      {children}
      {hint ? <p className="text-[11.5px] leading-5 text-slate-400">{hint}</p> : null}
    </div>
  );
}
