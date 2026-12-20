import { Grid2x2 } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { PasswordInput, TextInput } from '@/src/components/ui/Inputs';
import {
  SegmentedControl,
  type SegmentedOption,
} from '@/src/components/ui/SegmentedControl';
import type { MicrosoftAuthMode } from '@/src/types';
import { useSettingsStore } from '@/src/store/settings';
import { EngineTestButton } from './EngineTestButton';

const AUTH_OPTIONS: readonly SegmentedOption<MicrosoftAuthMode>[] = [
  { value: 'edge', label: 'Edge 免 Key 鉴权' },
  { value: 'azure', label: 'Azure Translator' },
];

export function MicrosoftConfigForm() {
  const config = useSettingsStore((state) => state.settings.engines.microsoft);
  const update = useSettingsStore((state) => state.update);

  return (
    <Card>
      <CardHeader
        icon={Grid2x2}
        title="Microsoft 翻译配置"
        description="复用 Edge 翻译鉴权，或填写 Azure Translator 的官方 Key 与区域。"
        action={<EngineTestButton engine="microsoft" />}
      />
      <CardBody className="space-y-4">
        <div>
          <div className="mb-2 text-[12.5px] font-medium text-slate-700">鉴权方式</div>
          <SegmentedControl
            value={config.authMode}
            options={AUTH_OPTIONS}
            ariaLabel="Microsoft 鉴权方式"
            onChange={(authMode) => {
              void update({ engines: { microsoft: { authMode } } });
            }}
          />
        </div>
        {config.authMode === 'edge' ? (
          <InfoCallout>
            免 Key 模式使用 edge.microsoft.com/translate/translatetext 文本接口。微软已于 2026 年停用旧的 /translate/auth JWT 鉴权端点，因此不再依赖 Token 刷新；请求仍只在 Background 内完成。
          </InfoCallout>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Azure Translator Key"
              htmlFor="microsoft-api-key"
              hint="只保存在本机扩展配置中，由 Background 读取。"
            >
              <PasswordInput
                id="microsoft-api-key"
                value={config.apiKey}
                placeholder="Azure 订阅密钥"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  void update({
                    engines: { microsoft: { apiKey: event.target.value } },
                  });
                }}
              />
            </Field>
            <Field
              label="Region"
              htmlFor="microsoft-region"
              hint="例如 eastasia、eastus，必须与密钥所属资源一致。"
            >
              <TextInput
                id="microsoft-region"
                value={config.region}
                placeholder="eastasia"
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => {
                  void update({
                    engines: { microsoft: { region: event.target.value } },
                  });
                }}
              />
            </Field>
          </div>
        )}
      </CardBody>
    </Card>
  );
}
