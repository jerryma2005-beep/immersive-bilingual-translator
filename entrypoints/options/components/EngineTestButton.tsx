import { useState } from 'react';
import { CheckCircle2, LoaderCircle, PlugZap, TriangleAlert } from 'lucide-react';
import type { EngineId } from '@/src/types';
import { Button } from '@/src/components/ui/Button';
import { useSettingsStore } from '@/src/store/settings';
import { getErrorMessage } from '@/src/utils/errors';
import { sendRuntimeMessage } from '@/src/utils/messaging';

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; detail: string }
  | { status: 'error'; detail: string };

interface EngineTestButtonProps {
  engine: EngineId;
}

/** 发送极小样本到 Background 测试连接；结果只在本页显示。 */
export function EngineTestButton({ engine }: EngineTestButtonProps) {
  const [state, setState] = useState<TestState>({ status: 'idle' });
  const saving = useSettingsStore(
    (store) => store.status === 'saving' || store.status === 'loading',
  );

  const runTest = async () => {
    setState({ status: 'testing' });
    try {
      const result = await sendRuntimeMessage('engine/test', { engine });
      setState(
        result.ok
          ? { status: 'success', detail: `${result.detail} · ${result.latencyMs} ms` }
          : { status: 'error', detail: result.detail },
      );
    } catch (error) {
      setState({ status: 'error', detail: getErrorMessage(error) });
    }
  };

  return (
    <div className="flex max-w-[250px] flex-col items-end gap-1.5">
      <Button
        size="sm"
        variant="secondary"
        disabled={saving || state.status === 'testing'}
        title="使用已保存的配置发送一条短文本进行真实连接测试"
        onClick={() => {
          void runTest();
        }}
      >
        {state.status === 'testing' ? (
          <LoaderCircle size={13} className="animate-spin" />
        ) : (
          <PlugZap size={13} />
        )}
        {state.status === 'testing' ? '测试中…' : '测试连接与延迟'}
      </Button>
      {state.status === 'success' ? (
        <p className="flex items-start gap-1 text-right text-[10.5px] leading-4 text-emerald-600">
          <CheckCircle2 size={12} className="mt-0.5 shrink-0" />
          <span>{state.detail}</span>
        </p>
      ) : null}
      {state.status === 'error' ? (
        <p
          role="alert"
          className="flex items-start justify-end gap-1 text-right text-[10.5px] leading-4 text-red-600"
        >
          <TriangleAlert size={12} className="mt-0.5 shrink-0" />
          <span className="break-words">{state.detail}</span>
        </p>
      ) : null}
    </div>
  );
}
