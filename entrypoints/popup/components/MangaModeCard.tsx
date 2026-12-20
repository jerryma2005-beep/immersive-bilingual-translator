import { Images } from 'lucide-react';
import { Switch } from '@/src/components/ui/Switch';
import { usePublicSettingsStore } from '@/src/store/public-settings';

/** Popup 中的图片/漫画模式开关：开启后当前页自动扫描大尺寸图片并按视口懒加载翻译。 */
export function MangaModeCard() {
  const settings = usePublicSettingsStore((state) => state.settings);
  const update = usePublicSettingsStore((state) => state.update);
  const saving = usePublicSettingsStore((state) => state.status === 'saving');
  if (!settings) return null;
  return (
    <section
      data-popup-manga-card=""
      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
            <Images size={15} />
          </span>
          <h2 className="text-[12.5px] font-semibold text-slate-800">图片与漫画</h2>
        </div>
        <span className="text-[10.5px] text-slate-400">阶段 6 · 离线 OCR / Vision</span>
      </div>
      <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5">
        <div className="min-w-0">
          <div className="text-[12px] font-medium text-slate-800">开启当前页漫画翻译模式</div>
          <p className="mt-0.5 text-[10.5px] leading-4 text-slate-500">
            自动扫描大尺寸图片、懒加载翻译并预取下一张；按 {settings.shortcuts.toggleImageTranslation} 切换原图 / 译图对比。
          </p>
        </div>
        <Switch
          checked={settings.image.mangaMode}
          disabled={saving}
          ariaLabel="开启当前页漫画翻译模式"
          onCheckedChange={(mangaMode) => {
            void update({ image: { mangaMode } });
          }}
        />
      </div>
      <p className="mt-2 text-[10.5px] leading-4 text-slate-400">
        也可悬停大于 150×150 的图片点击右上角「译」，或右键图片选择「翻译此图片」。
      </p>
    </section>
  );
}
