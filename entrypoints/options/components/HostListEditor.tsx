import { Globe2, Plus, TriangleAlert, X } from 'lucide-react';
import { useId, useState } from 'react';
import type { FormEvent } from 'react';
import { Button } from '@/src/components/ui/Button';
import { TextInput } from '@/src/components/ui/Inputs';
import { normalizeSiteRule } from '@/src/utils/site';

interface HostListEditorProps {
  list: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
  emptyHint: string;
}

export function HostListEditor({
  list,
  onChange,
  disabled = false,
  emptyHint,
}: HostListEditorProps) {
  const errorId = useId();
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = normalizeSiteRule(draft);
    if (!normalized) {
      setError('请输入有效域名，例如 example.com 或 *.example.com');
      return;
    }
    if (list.includes(normalized)) {
      setError('该规则已在列表中');
      return;
    }
    onChange([...list, normalized]);
    setDraft('');
    setError(null);
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Globe2
            size={15}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
          />
          <TextInput
            value={draft}
            disabled={disabled}
            spellCheck={false}
            autoComplete="off"
            placeholder="example.com 或 *.example.com"
            aria-label="要添加的网站域名"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            className="!pl-9 font-mono text-[13px]"
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError(null);
            }}
          />
        </div>
        <Button
          type="submit"
          variant="primary"
          disabled={disabled || !draft.trim()}
          className="shrink-0"
        >
          <Plus size={15} />
          添加规则
        </Button>
      </form>
      {error ? (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-xs text-red-600">
          <TriangleAlert size={13} />
          {error}
        </p>
      ) : null}

      {list.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-slate-400 shadow-sm ring-1 ring-slate-200/70">
            <Globe2 size={17} />
          </span>
          <p className="mt-3 max-w-sm text-[12px] leading-5 text-slate-400">{emptyHint}</p>
        </div>
      ) : (
        <ul className="flex flex-wrap gap-2" aria-label="网站规则列表">
          {list.map((rule) => (
            <li
              key={rule}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 py-1 pl-2.5 pr-1 text-[12px] font-medium text-slate-600"
            >
              <span className="max-w-[280px] truncate font-mono" title={rule}>
                {rule}
              </span>
              <button
                type="button"
                disabled={disabled}
                aria-label={`移除网站规则 ${rule}`}
                title="移除"
                onClick={() => onChange(list.filter((item) => item !== rule))}
                className="rounded-md p-1 text-slate-400 transition-colors hover:bg-white hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 disabled:opacity-50"
              >
                <X size={12} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-[11px] leading-5 text-slate-400">
        精确规则如 example.com 只匹配该主机；*.example.com 匹配它的子域名。端口与路径会被忽略，保存时自动转为小写。
      </p>
    </div>
  );
}
