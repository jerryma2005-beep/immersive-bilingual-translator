import { SlidersHorizontal } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { Select } from '@/src/components/ui/Inputs';
import { NumberInput } from '@/src/components/ui/NumberInput';
import { SOURCE_LANGUAGES, TARGET_LANGUAGES } from '@/src/config/languages';
import { useSettingsStore } from '@/src/store/settings';

export function RequestTuningCard() {
  const settings = useSettingsStore((state) => state.settings);
  const update = useSettingsStore((state) => state.update);
  const { translation } = settings;

  return (
    <Card>
      <CardHeader
        icon={SlidersHorizontal}
        title="请求调度"
        description="控制语言、批量打包大小与最大并发；这些参数会由阶段 2 的 EngineManager 读取。"
      />
      <CardBody className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="源语言" htmlFor="source-lang">
            <Select
              id="source-lang"
              value={translation.sourceLang}
              onChange={(event) => {
                void update({ translation: { sourceLang: event.target.value } });
              }}
            >
              {SOURCE_LANGUAGES.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="目标语言" htmlFor="target-lang">
            <Select
              id="target-lang"
              value={translation.targetLang}
              onChange={(event) => {
                void update({ translation: { targetLang: event.target.value } });
              }}
            >
              {TARGET_LANGUAGES.map((language) => (
                <option key={language.value} value={language.value}>
                  {language.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="最大并发数"
            htmlFor="concurrency"
            hint="同一时刻最多在途的翻译请求数（1–10）。"
          >
            <NumberInput
              id="concurrency"
              value={translation.concurrency}
              min={1}
              max={10}
              suffix="路"
              onChange={(value) => {
                void update({ translation: { concurrency: value } });
              }}
            />
          </Field>
          <Field
            label="批量字符上限"
            htmlFor="batch-char-limit"
            hint="单次打包的源文本字符数上限（200–12000）。"
          >
            <NumberInput
              id="batch-char-limit"
              value={translation.batchCharLimit}
              min={200}
              max={12000}
              step={100}
              suffix="字符"
              onChange={(value) => {
                void update({ translation: { batchCharLimit: value } });
              }}
            />
          </Field>
        </div>
      </CardBody>
    </Card>
  );
}
