import { Captions, Palette, Type } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { SegmentedControl } from '@/src/components/ui/SegmentedControl';
import { Switch } from '@/src/components/ui/Switch';
import type { SubtitleOrder } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { SubtitlePreview } from '../components/SubtitlePreview';

const ORDER_OPTIONS: readonly { value: SubtitleOrder; label: string }[] = [
  { value: 'original-first', label: '原文在上' },
  { value: 'translation-first', label: '译文在上' },
];

interface ColorFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (color: string) => void;
}

function ColorField({ id, label, value, onChange }: ColorFieldProps) {
  return (
    <Field label={label} htmlFor={id} hint={`当前色值 ${value.toUpperCase()}`}>
      <div className="flex items-center gap-2">
        <label className="relative h-10 w-12 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-slate-200 shadow-sm focus-within:ring-4 focus-within:ring-indigo-500/10">
          <span aria-hidden="true" className="absolute inset-0" style={{ backgroundColor: value }} />
          <input
            id={id}
            type="color"
            value={value}
            aria-label={`选择${label}`}
            onChange={(event) => onChange(event.target.value)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          />
        </label>
        <span className="font-mono text-[11.5px] uppercase text-slate-500">{value}</span>
      </div>
    </Field>
  );
}

/** Options → YouTube 字幕：开关、主副顺序、字号、颜色、遮罩透明度与垂直位置。 */
export function YoutubeSection() {
  const youtube = useSettingsStore((state) => state.settings.youtube);
  const update = useSettingsStore((state) => state.update);
  const patch = (next: Partial<typeof youtube>) => {
    void update({ youtube: next });
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-5">
        <InfoCallout>
          阶段 5 已接入 YouTube 双语字幕：MAIN world 读取字幕轨道并旁路捕获 timedtext，ASR 自动字幕按时间间隙与标点合并为语义句，再由三引擎批量翻译、按字符比例映射回原时间轴。播放器右下角「译」按钮可开关双语字幕、切换轨道并下载字幕；Popup 中也可下载 SRT / VTT / ASS / TXT。
        </InfoCallout>

        <Card>
          <CardHeader
            icon={Captions}
            title="双语字幕"
            description="仅作用于 youtube.com 的 watch / shorts / live 页面；切换视频会自动重置字幕状态与在途翻译。"
          />
          <CardBody className="space-y-5">
            <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
              <div className="min-w-0">
                <div className="text-[12.5px] font-medium text-slate-800">开启 YouTube 双语字幕</div>
                <div className="mt-0.5 text-[11px] leading-5 text-slate-500">
                  关闭后不加载字幕、不发起翻译请求；原生 CC 若由插件开启会自动关闭。
                </div>
              </div>
              <Switch
                checked={youtube.bilingualSubtitles}
                ariaLabel="开启 YouTube 双语字幕"
                onCheckedChange={(bilingualSubtitles) => patch({ bilingualSubtitles })}
              />
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <Field label="主副字幕顺序" hint="原上译下或译上原下；可在播放器菜单中临时选择导出顺序。">
                <SegmentedControl
                  value={youtube.subtitleOrder}
                  options={ORDER_OPTIONS}
                  ariaLabel="选择字幕主副顺序"
                  onChange={(subtitleOrder) => patch({ subtitleOrder })}
                />
              </Field>
              <Field
                label="字幕字号"
                htmlFor="youtube-font-size"
                hint={`${youtube.fontSize}px · 范围 12–48 px`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={12}
                    max={48}
                    step={1}
                    value={youtube.fontSize}
                    aria-label="调整字幕字号"
                    onChange={(event) => patch({ fontSize: Number(event.target.value) })}
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-indigo-600"
                  />
                  <NumberInput
                    id="youtube-font-size"
                    value={youtube.fontSize}
                    min={12}
                    max={48}
                    suffix="px"
                    className="w-[92px]"
                    onChange={(fontSize) => patch({ fontSize })}
                  />
                </div>
              </Field>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            icon={Palette}
            title="字幕外观"
            description="颜色用于播放器字幕层与 ASS 导出；半透明背景与垂直位置会实时预览并即时保存。"
          />
          <CardBody className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <ColorField
                id="youtube-original-color"
                label="原文字幕颜色"
                value={youtube.originalColor}
                onChange={(originalColor) => patch({ originalColor })}
              />
              <ColorField
                id="youtube-translation-color"
                label="译文字幕颜色"
                value={youtube.translationColor}
                onChange={(translationColor) => patch({ translationColor })}
              />
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <Field
                label="字幕背景遮罩"
                htmlFor="youtube-background-opacity"
                hint={`${Math.round(youtube.backgroundOpacity * 100)}% 不透明度 · 0% 为透明背景`}
              >
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(youtube.backgroundOpacity * 100)}
                    aria-label="调整字幕背景遮罩不透明度"
                    onChange={(event) =>
                      patch({ backgroundOpacity: Number(event.target.value) / 100 })
                    }
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-indigo-600"
                  />
                  <span className="w-[52px] text-right text-[12px] tabular-nums text-slate-500">
                    {Math.round(youtube.backgroundOpacity * 100)}%
                  </span>
                </div>
              </Field>
              <Field
                label="字幕垂直位置"
                htmlFor="youtube-offset-percent"
                hint="距播放器底部百分比（2–70%）；在播放器中直接拖动字幕会同步更新此值。"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={2}
                    max={70}
                    step={0.5}
                    value={youtube.offsetPercent}
                    aria-label="调整字幕距播放器底部的位置"
                    onChange={(event) => patch({ offsetPercent: Number(event.target.value) })}
                    className="h-1.5 min-w-0 flex-1 cursor-pointer accent-indigo-600"
                  />
                  <NumberInput
                    id="youtube-offset-percent"
                    value={youtube.offsetPercent}
                    min={2}
                    max={70}
                    step={0.5}
                    suffix="%"
                    className="w-[92px]"
                    onChange={(offsetPercent) => patch({ offsetPercent })}
                  />
                </div>
              </Field>
            </div>
          </CardBody>
        </Card>

        <div className="flex items-start gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-[11.5px] leading-5 text-slate-500 shadow-card">
          <Type size={14} className="mt-0.5 shrink-0 text-indigo-500" />
          <span>
            导出文件名自动格式化为「视频标题_语言代码_双语/译文/原文.ext」，并过滤非法文件名字符。仅原文导出使用字幕轨道语言代码，双语与仅译文使用译文语言代码。所有导出都在本机生成，不上传任何数据。
          </span>
        </div>
      </div>

      <div className="xl:sticky xl:top-8 xl:self-start">
        <SubtitlePreview settings={youtube} />
      </div>
    </div>
  );
}
