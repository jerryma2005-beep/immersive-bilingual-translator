import {
  AlignLeft,
  Columns2,
  EyeOff,
  Highlighter,
  Minus,
  Palette,
  Quote,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { TextInput } from '@/src/components/ui/Inputs';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { THEME_OPTIONS } from '@/src/config/options';
import type { BilingualTheme, DisplayMode } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { cn } from '@/src/utils/cn';
import { TranslationPreview } from '../components/TranslationPreview';

const THEME_ICONS: Record<BilingualTheme, LucideIcon> = {
  muted: Type,
  bar: Quote,
  underline: Minus,
  highlight: Highlighter,
  blur: EyeOff,
};

const DISPLAY_MODES: readonly {
  id: DisplayMode;
  label: string;
  description: string;
  icon: LucideIcon;
}[] = [
  { id: 'bilingual', label: '双语对照', description: '原文下方紧跟译文，适合精读与学习。', icon: Columns2 },
  { id: 'translated', label: '仅译文', description: '隐藏原文、只显示译文，阅读更沉浸。', icon: AlignLeft },
];

export function AppearanceSection() {
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);
  const { displayMode, style } = settings;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <Card>
          <CardHeader
            title="显示模式"
            description="决定页面中始终保留原文，还是只呈现译文。Popup 中也可以快速切换。"
          />
          <CardBody>
            <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="显示模式">
              {DISPLAY_MODES.map((mode) => {
                const Icon = mode.icon;
                const selected = displayMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => {
                      void update({ displayMode: mode.id });
                    }}
                    className={cn(
                      'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                      selected
                        ? 'border-indigo-300 bg-indigo-50/50 ring-4 ring-indigo-500/[0.06]'
                        : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                    )}
                  >
                    <span
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                        selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500',
                      )}
                    >
                      <Icon size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold text-slate-900">
                        {mode.label}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] leading-5 text-slate-500">
                        {mode.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={Palette}
            title="译文样式"
            description="选择最舒适的视觉层级；所有主题最终都由 CSS 变量注入 Shadow DOM 与页内译文节点。"
          />
          <CardBody className="space-y-5">
            <div>
              <div className="mb-2 text-[12.5px] font-medium text-slate-700">主题</div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {THEME_OPTIONS.map((theme) => {
                  const Icon = THEME_ICONS[theme.id];
                  const selected = style.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        void update({ style: { theme: theme.id } });
                      }}
                      className={cn(
                        'flex items-start gap-3 rounded-xl border p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                        selected
                          ? 'border-indigo-300 bg-indigo-50/50 ring-4 ring-indigo-500/[0.06]'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg',
                          selected ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-500',
                        )}
                      >
                        <Icon size={14} />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[12.5px] font-medium text-slate-900">
                          {theme.label}
                        </span>
                        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">
                          {theme.description}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <Field
                label="译文颜色"
                htmlFor="translation-color"
                hint={`当前色值 ${style.translationColor.toUpperCase()}`}
              >
                <div className="flex items-center gap-2">
                  <label className="relative h-10 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 shadow-sm focus-within:ring-4 focus-within:ring-indigo-500/10">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0"
                      style={{ backgroundColor: style.translationColor }}
                    />
                    <input
                      id="translation-color"
                      type="color"
                      value={style.translationColor}
                      aria-label="选择译文颜色"
                      onChange={(event) => {
                        void update({ style: { translationColor: event.target.value } });
                      }}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </label>
                  <TextInput
                    value={style.translationColor}
                    readOnly
                    aria-label="当前译文颜色值"
                    className="max-w-[130px] bg-slate-50 font-mono text-[12px] uppercase text-slate-500"
                  />
                </div>
              </Field>
              <Field
                label="译文字号"
                htmlFor="translation-font-size"
                hint={`${style.fontSize}px · 范围 12–24 px`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={12}
                    max={24}
                    step={1}
                    value={style.fontSize}
                    aria-label="调整译文字号"
                    onChange={(event) => {
                      void update({ style: { fontSize: Number(event.target.value) } });
                    }}
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-indigo-600"
                  />
                  <NumberInput
                    id="translation-font-size"
                    value={style.fontSize}
                    min={12}
                    max={24}
                    suffix="px"
                    className="w-[92px]"
                    onChange={(fontSize) => {
                      void update({ style: { fontSize } });
                    }}
                  />
                </div>
              </Field>
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="xl:sticky xl:top-8 xl:self-start">
        <TranslationPreview style={style} />
      </div>
    </div>
  );
}
