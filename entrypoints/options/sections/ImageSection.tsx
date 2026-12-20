import { Image as ImageIcon, Type } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { Switch } from '@/src/components/ui/Switch';
import { useSettingsStore } from '@/src/store/settings';
import { ImagePipelineFields } from '../components/ImagePipelineFields';

/** Options → 图片与漫画：管线选择（子组件）、漫画横竖排与使用说明。 */
export function ImageSection() {
  const image = useSettingsStore((state) => state.settings.image);
  const shortcut = useSettingsStore((state) => state.settings.shortcuts.toggleImageTranslation);
  const update = useSettingsStore((state) => state.update);
  const patch = (next: Partial<typeof image>) => {
    void update({ image: next });
  };

  return (
    <div className="space-y-5">
      <InfoCallout>
        阶段 6 已接入图片与漫画翻译：悬停大于 150×150 的图片点击右上角「译」、右键图片选择「翻译此图片」，或在悬浮球 /
        Popup 开启漫画模式自动扫描大尺寸图片（按视口懒加载并预取下一张）。所有远程图片都由 Background 携带页面 Referer
        拉取为 Base64，避免 CORS 与 Canvas 污染；Canvas 擦除原文后自动选择字号、横竖排与对比描边。快捷键（默认{' '}
        {shortcut}）切换原图 / 译图对比。
      </InfoCallout>

      <Card>
        <CardHeader
          icon={ImageIcon}
          title="识别与翻译管线"
          description="两条管线共用同一套 Background 取图、文字块规范化与 Canvas 重绘流程；可按图片类型随时切换。"
        />
        <CardBody className="space-y-5">
          <ImagePipelineFields image={image} patch={patch} />
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          icon={Type}
          title="漫画与重排"
          description="影响 Canvas 重绘时的文字方向；识别与翻译块尺寸、位置保持原图不变。"
        />
        <CardBody className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
            <div className="min-w-0">
              <div className="text-[12.5px] font-medium text-slate-800">漫画译文强制横排</div>
              <div className="mt-0.5 text-[11px] leading-5 text-slate-500">
                关闭时根据 bbox 实际宽高比与识别方向自动判断横排 / 竖排（日漫气泡竖排会按列从右到左排字）；开启后统一横排，阅读更轻松。
              </div>
            </div>
            <Switch
              checked={image.forceHorizontal}
              ariaLabel="漫画译文强制横排"
              onCheckedChange={(forceHorizontal) => patch({ forceHorizontal })}
            />
          </div>
          <div className="flex items-start gap-2 text-[11.5px] leading-5 text-slate-500">
            <Type size={14} className="mt-0.5 shrink-0 text-indigo-500" />
            <span>
              翻译完成后，图片左上角会出现「原图」按钮（悬停临时透视原文）与关闭按钮；快捷键{' '}
              <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px]">
                {shortcut}
              </kbd>{' '}
              可全局切换原图 / 译图对比。可在「快捷键」分区修改。
            </span>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
