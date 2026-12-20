import { Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/src/utils/cn';

interface InfoCalloutProps {
  children: ReactNode;
  className?: string;
}

export function InfoCallout({ children, className }: InfoCalloutProps) {
  return (
    <div
      className={cn(
        'flex items-start gap-2.5 rounded-xl border border-indigo-100/80 bg-indigo-50/60 px-3.5 py-3 text-[12px] leading-5 text-indigo-950/70',
        className,
      )}
    >
      <Info size={15} className="mt-0.5 shrink-0 text-indigo-500" />
      <div>{children}</div>
    </div>
  );
}
