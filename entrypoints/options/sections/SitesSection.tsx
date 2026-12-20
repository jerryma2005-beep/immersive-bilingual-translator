import { ListFilter, ShieldCheck, ShieldOff } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import type { SiteRuleMode } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { cn } from '@/src/utils/cn';
import { HostListEditor } from '../components/HostListEditor';

const SITE_MODES: readonly {
  mode: SiteRuleMode;
  label: string;
  description: string;
  icon: typeof ShieldCheck;
}[] = [
  {
    mode: 'blacklist',
    label: '黑名单模式',
    description: '默认在所有网站启用翻译，只排除下方列表中的网站。',
    icon: ShieldOff,
  },
  {
    mode: 'whitelist',
    label: '白名单模式',
    description: '默认不翻译任何网站，只在下方列表中的网站启用。',
    icon: ShieldCheck,
  },
];

export function SitesSection() {
  const siteRules = useSettingsStore((state) => state.settings.siteRules);
  const update = useSettingsStore((state) => state.update);
  const saving = useSettingsStore((state) => state.status === 'saving');
  const isBlacklist = siteRules.mode === 'blacklist';

  return (
    <div className="space-y-5">
      <InfoCallout>
        网站启停状态只有一份来源：Options 的规则列表与 Popup 的“当前网站”开关会读写同一份 siteRules 配置。Content Script 只接收公开配置。
      </InfoCallout>

      <Card>
        <CardHeader
          title="网站规则模式"
          description="决定规则列表的含义；切换模式不会清空已有列表，请留意同一列表在新模式下的作用会反转。"
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="网站规则模式">
            {SITE_MODES.map((item) => {
              const Icon = item.icon;
              const selected = siteRules.mode === item.mode;
              return (
                <button
                  key={item.mode}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={saving}
                  onClick={() => {
                    void update({ siteRules: { mode: item.mode } });
                  }}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:cursor-not-allowed disabled:opacity-60',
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
                      {item.label}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-5 text-slate-500">
                      {item.description}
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
          icon={ListFilter}
          title={isBlacklist ? '不翻译的网站' : '允许翻译的网站'}
          description={
            isBlacklist
              ? '列出的网站会由 Popup 开关显示为“已关闭”；其他网站默认启用。'
              : '只有列出的网站会由 Popup 开关显示为“已启用”。'
          }
          action={
            <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-500 ring-1 ring-slate-200">
              {siteRules.list.length} 条规则
            </span>
          }
        />
        <CardBody>
          <HostListEditor
            list={siteRules.list}
            disabled={saving}
            emptyHint={
              isBlacklist
                ? '还没有排除任何网站。默认在所有可注入的网站启用翻译。'
                : '还没有允许任何网站。添加域名后，仅这些网站会启用翻译。'
            }
            onChange={(list) => {
              void update({ siteRules: { list } });
            }}
          />
        </CardBody>
      </Card>
    </div>
  );
}
