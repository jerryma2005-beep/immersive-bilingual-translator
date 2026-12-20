import { Languages } from 'lucide-react';
import { cn } from '@/src/utils/cn';

const SIZES = {
  sm: { box: 'h-8 w-8 rounded-[10px]', icon: 16 },
  md: { box: 'h-10 w-10 rounded-[13px]', icon: 20 },
  lg: { box: 'h-12 w-12 rounded-2xl', icon: 24 },
} as const;

interface BrandMarkProps {
  size?: keyof typeof SIZES;
  className?: string;
}

export function BrandMark({ size = 'md', className }: BrandMarkProps) {
  const config = SIZES[size];
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-indigo-500 via-violet-500 to-teal-400 text-white shadow-lg shadow-indigo-500/20 ring-1 ring-white/20',
        config.box,
        className,
      )}
    >
      <Languages size={config.icon} strokeWidth={2.2} />
    </span>
  );
}
