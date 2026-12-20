import { BrainCircuit } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { PasswordInput, TextArea, TextInput } from '@/src/components/ui/Inputs';
import { DEEPSEEK_MODEL_PRESETS } from '@/src/config/options';
import { useSettingsStore } from '@/src/store/settings';
import { EngineTestButton } from './EngineTestButton';

const MODEL_LIST_ID = 'deepseek-model-presets';

export function DeepSeekConfigForm() {
  const config = useSettingsStore((state) => state.settings.engines.deepseek);
  const update = useSettingsStore((state) => state.update);

  return (
    <Card>
      <CardHeader
        icon={BrainCircuit}
        title="DeepSeek 翻译配置"
        description="BYOK · 兼容 OpenAI /v1/chat/completions 协议，可接官方 API 或自建中转网关。"
        action={<EngineTestButton engine="deepseek" />}
      />
      <CardBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="API Key"
            htmlFor="deepseek-api-key"
            hint="仅保存在本机 chrome.storage.local；只会由 Background 发往你配置的 Base URL。"
          >
            <PasswordInput
              id="deepseek-api-key"
              value={config.apiKey}
              placeholder="sk-..."
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => {
                void update({ engines: { deepseek: { apiKey: event.target.value } } });
              }}
            />
          </Field>
          <Field
            label="Base URL"
            htmlFor="deepseek-base-url"
            hint="默认 https://api.deepseek.com；适配层会拼接 /v1/chat/completions。"
          >
            <TextInput
              id="deepseek-base-url"
              value={config.baseUrl}
              placeholder="https://api.deepseek.com"
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-[13px]"
              onChange={(event) => {
                void update({ engines: { deepseek: { baseUrl: event.target.value } } });
              }}
            />
          </Field>
        </div>
        <Field
          label="Model"
          htmlFor="deepseek-model"
          hint="DeepSeek 官方 API：deepseek-flash（当前即 DeepSeek-V4.1-Flash-1214）、deepseek-v4-pro；旧 deepseek-v4-flash 仍可调用。也可以直接输入其他兼容服务的自定义 Model ID。"
          className="max-w-2xl"
        >
          <TextInput
            id="deepseek-model"
            list={MODEL_LIST_ID}
            value={config.model}
            placeholder="deepseek-flash"
            autoComplete="off"
            spellCheck={false}
            className="font-mono text-[13px]"
            onChange={(event) => {
              void update({ engines: { deepseek: { model: event.target.value } } });
            }}
          />
          <datalist id={MODEL_LIST_ID}>
            {DEEPSEEK_MODEL_PRESETS.map((model) => (
              <option key={model} value={model} />
            ))}
          </datalist>
        </Field>
        <Field
          label="System Prompt"
          htmlFor="deepseek-system-prompt"
          hint="可自定义翻译风格，例如“信达雅技术文档”“口语化字幕”“二次元漫画拟声词”。该 Prompt 只随 DeepSeek 请求发送。"
        >
          <TextArea
            id="deepseek-system-prompt"
            value={config.systemPrompt}
            rows={4}
            spellCheck={false}
            placeholder="你是一名专业翻译引擎……"
            onChange={(event) => {
              void update({
                engines: { deepseek: { systemPrompt: event.target.value } },
              });
            }}
          />
        </Field>
      </CardBody>
    </Card>
  );
}
