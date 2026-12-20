import { ENGINE_OPTIONS } from '@/src/config/options';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { useSettingsStore } from '@/src/store/settings';
import { DeepSeekConfigForm } from '../components/DeepSeekConfigForm';
import { EnginePickerCard } from '../components/EnginePickerCard';
import { GoogleConfigForm } from '../components/GoogleConfigForm';
import { MicrosoftConfigForm } from '../components/MicrosoftConfigForm';
import { RequestTuningCard } from '../components/RequestTuningCard';

export function EnginesSection() {
  const engine = useSettingsStore((state) => state.settings.translation.engine);
  const update = useSettingsStore((state) => state.update);
  const saving = useSettingsStore((state) => state.status === 'saving');

  return (
    <div className="space-y-5">
      <InfoCallout>
        修改会立即自动保存。点击引擎配置右上角的「测试连接与延迟」可发送一条短文本做真实检测；Google 与 Microsoft 免 Key 即可使用，DeepSeek 需要填写自己的 API Key。
      </InfoCallout>

      <div>
        <div className="mb-3 flex items-end justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">默认翻译内核</h2>
            <p className="mt-1 text-[12px] text-slate-500">
              仅内置以下三个引擎，不引入其他翻译服务。
            </p>
          </div>
          <span className="hidden text-[11px] text-slate-400 sm:block">点击卡片切换并展开配置</span>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {ENGINE_OPTIONS.map((option) => (
            <EnginePickerCard
              key={option.id}
              option={option}
              selected={option.id === engine}
              disabled={saving}
              onSelect={() => {
                void update({ translation: { engine: option.id } });
              }}
            />
          ))}
        </div>
      </div>

      <RequestTuningCard />
      {engine === 'google' ? <GoogleConfigForm /> : null}
      {engine === 'microsoft' ? <MicrosoftConfigForm /> : null}
      {engine === 'deepseek' ? <DeepSeekConfigForm /> : null}
    </div>
  );
}
