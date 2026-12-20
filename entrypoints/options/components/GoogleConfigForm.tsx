import { Earth } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { PasswordInput } from '@/src/components/ui/Inputs';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/src/components/ui/SegmentedControl';
import type { GoogleAuthMode } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { EngineTestButton } from './EngineTestButton';

const AUTH_OPTIONS: readonly SegmentedOption<GoogleAuthMode>[] = [
  { value: 'free', label: '免 Key 网页接口' },
  { value: 'official', label: '官方 Cloud Translation' },
];

export function GoogleConfigForm() {
  const config = useSettingsStore((state) => state.settings.engines.google);
  const update = useSettingsStore((state) => state.update);

  return (
    <Card>
      <CardHeader
        icon={Earth}
        title="Google 翻译配置"
        description="无需 Key 即可开始；如果已有官方 Cloud Translation 凭证，可切换为官方模式。"
        action={<EngineTestButton engine="google" />}
      />
      <CardBody className="space-y-4">
        <div>
          <div className="mb-2 text-[12.5px] font-medium text-slate-700">鉴权方式</div>
          <SegmentedControl
            value={config.authMode}
            options={AUTH_OPTIONS}
            ariaLabel="Google 鉴权方式"
            onChange={(authMode) => {
              void update({ engines: { google: { authMode } } });
            }}
          />
        </div>
        {config.authMode === 'free' ? (
          <InfoCallout>
            当前使用 translate.googleapis.com 的免 Key 网页接口。长段落会自动按自然句边界分片，把单次请求控制在安全字符数内，避免触发 414 或风控。
          </InfoCallout>
        ) : (
          <Field
            label="官方 API Key"
            htmlFor="google-api-key"
            hint="只保存在本机扩展配置中，由 Background 发起请求；不会下发给 Content Script，也不要提交到代码仓库。"
            className="max-w-2xl"
          >
            <PasswordInput
              id="google-api-key"
              value={config.apiKey}
              placeholder="AIza..."
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                void update({ engines: { google: { apiKey: event.target.value } } });
              }}
            />
          </Field>
        )}
      </CardBody>
    </Card>
  );
}
