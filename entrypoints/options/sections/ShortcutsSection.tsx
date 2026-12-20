import { Keyboard, RotateCcw } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { DEFAULT_SETTINGS } from '@/src/config/defaults';
import { useSettingsStore } from '@/src/store/settings';
import { ShortcutRecorder } from '../components/ShortcutRecorder';

const SHORTCUT_ROWS = [
  {
    id: 'toggle-bilingual',
    field: 'toggleBilingual' as const,
    label: '切换全文双语 / 原文',
    hint: '一键显示或还原整页译文，不丢失已翻译缓存。',
    modifierOnly: false,
  },
  {
    id: 'toggle-image-translation',
    field: 'toggleImageTranslation' as const,
    label: '图片 / 漫画：原图 ↔ 译图',
    hint: '在已翻译的网页图片/漫画上切换显示原图与译文覆盖层。',
    modifierOnly: false,
  },
  {
    id: 'translate-full-page',
    field: 'translateFullPage' as const,
    label: '翻译整个页面',
    hint: '忽略正文区域识别，翻译整页所有符合条件的文本块；再按一次恢复视口懒加载。',
    modifierOnly: false,
  },
  {
    id: 'hover-translate',
    field: 'hoverTranslate' as const,
    label: '悬停翻译当前段落',
    hint: '只录制一个修饰键；按住它并把鼠标悬停在段落上即可翻译。',
    modifierOnly: true,
  },
];

const MODIFIER_LABELS: Record<string, string> = {
  Control: '按住 Control',
  Alt: '按住 Alt',
  Shift: '按住 Shift',
  Meta: '按住 Meta',
  OS: '按住系统键',
};

export function ShortcutsSection() {
  const shortcuts = useSettingsStore((state) => state.settings.shortcuts);
  const update = useSettingsStore((state) => state.update);

  return (
    <div className="space-y-5">
      <InfoCallout>
        四项网页快捷键均已接入：默认 Alt+A 切换双语/原文、Alt+I 切换图片原图/译图、Alt+W 强制整页、按住 Control 悬停单段。
        强制整页仍会跳过代码、输入框、导航与站点排除区；再按一次恢复视口懒加载。录制时请点击右侧按钮后按下组合键，按 Esc 取消。
      </InfoCallout>

      <Card>
        <CardHeader
          icon={Keyboard}
          title="网页翻译与图片快捷键"
          description="避免与浏览器保留快捷键冲突；macOS 上 Alt 对应 Option。"
          action={
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                void update({ shortcuts: { ...DEFAULT_SETTINGS.shortcuts } });
              }}
            >
              <RotateCcw size={13} />
              恢复推荐值
            </Button>
          }
        />
        <CardBody className="p-0">
          <div className="divide-y divide-slate-100">
            {SHORTCUT_ROWS.map((row) => (
              <div
                key={row.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <label
                    htmlFor={`shortcut-${row.id}`}
                    className="block text-[13px] font-medium text-slate-800"
                  >
                    {row.label}
                  </label>
                  <p className="mt-1 text-[11.5px] leading-5 text-slate-500">{row.hint}</p>
                </div>
                <div className="shrink-0">
                  <ShortcutRecorder
                    id={`shortcut-${row.id}`}
                    value={shortcuts[row.field]}
                    modifierOnly={row.modifierOnly}
                    onChange={(value) => {
                      void update({ shortcuts: { [row.field]: value } });
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="快捷键说明" description="四项网页快捷键均已生效；修改配置后无需刷新当前页面。" />
        <CardBody className="grid gap-2.5 pt-0 sm:grid-cols-2">
          {[
            [shortcuts.toggleBilingual, '网页双语 / 原文切换 · 已生效'],
            [shortcuts.toggleImageTranslation, '图片 / 漫画 原图 ↔ 译图 · 已生效'],
            [shortcuts.translateFullPage, '强制翻译整页（再按恢复懒加载）· 已生效'],
            [MODIFIER_LABELS[shortcuts.hoverTranslate] ?? `按住 ${shortcuts.hoverTranslate}`, '悬停段落即时翻译 · 已生效'],
            ['自定义组合键', '可改为 Alt + Q / Alt + E 等 · 统一由页面快捷键控制器监听'],
          ].map(([keys, label]) => (
            <div
              key={keys}
              className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5"
            >
              <span className="text-[12px] text-slate-600">{label}</span>
              <kbd className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[10.5px] text-slate-500 shadow-sm">
                {keys}
              </kbd>
            </div>
          ))}
        </CardBody>
      </Card>
    </div>
  );
}
