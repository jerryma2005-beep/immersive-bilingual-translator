import { Eye, Sparkles } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { BilingualTheme, StyleSettings } from '@/src/types';
import { cn } from '@/src/utils/cn';

function translationStyle(theme: BilingualTheme, color: string): CSSProperties {
  switch (theme) {
    case 'bar':
      return {
        color,
        borderLeft: '3px solid #818cf8',
        paddingLeft: '12px',
      };
    case 'underline':
      return {
        color,
        textDecorationLine: 'underline',
        textDecorationStyle: 'dashed',
        textDecorationColor: color,
        textDecorationThickness: '1px',
        textUnderlineOffset: '4px',
      };
    case 'highlight':
      return {
        color,
        backgroundColor: `${color}1c`,
        borderRadius: '6px',
        padding: '2px 6px',
        marginLeft: '-6px',
      };
    case 'blur':
    case 'muted':
    default:
      return { color };
  }
}

interface TranslationPreviewProps {
  style: StyleSettings;
}

export function TranslationPreview({ style }: TranslationPreviewProps) {
  const { theme, translationColor, fontSize } = style;
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
          <Eye size={14} className="text-indigo-500" />
          实时预览
        </div>
        <span className="rounded-full bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-400">
          article / p
        </span>
      </div>
      <div className="bg-gradient-to-b from-white to-slate-50/70 p-5">
        <div className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-slate-400">
          Original
        </div>
        <p className="mt-2 text-[15px] leading-7 text-slate-800">
          Great reading is not about replacing the original — it is about keeping both voices in
          view.
        </p>
        <div className="mt-4">
          <span className="text-[10.5px] font-medium uppercase tracking-[0.18em] text-slate-400">
            译文预览
          </span>
          <p
            className={cn(
              'mt-2 leading-7 transition-[filter] duration-300',
              theme === 'blur' && 'blur-[4px] hover:blur-none',
            )}
            style={{ ...translationStyle(theme, translationColor), fontSize: `${fontSize}px` }}
          >
            好的阅读不是取代原文，而是让两种声音同时在场。
          </p>
          {theme === 'blur' ? (
            <p className="mt-2 text-[11px] text-slate-400">将鼠标移到译文上即可临时聚焦查看。</p>
          ) : null}
        </div>
        <div className="mt-5 flex items-start gap-2 border-t border-dashed border-slate-200 pt-4 text-[11px] leading-5 text-slate-400">
          <Sparkles size={12} className="mt-0.5 shrink-0" />
          实际注入网页时样式封装在 Shadow DOM 中，不污染宿主页面 CSS。
        </div>
      </div>
    </div>
  );
}
