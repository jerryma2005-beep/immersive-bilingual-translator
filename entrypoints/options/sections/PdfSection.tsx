import { Download, FileText, Laptop, Server } from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/src/components/ui/Card';
import { Field } from '@/src/components/ui/Field';
import { InfoCallout } from '@/src/components/ui/InfoCallout';
import { TextInput } from '@/src/components/ui/Inputs';
import type { PdfLayoutMode } from '@/src/types/settings';
import { useSettingsStore } from '@/src/store/settings';
import { cn } from '@/src/utils/cn';

const LAYOUT_MODES: readonly {
  id: PdfLayoutMode;
  label: string;
  description: string;
  icon: typeof Laptop;
}[] = [
  {
    id: 'local',
    label: '本地排版（模式 A）',
    description:
      '纯浏览器完成：PDF.js 提取文本与坐标、段落/双栏合并、三引擎翻译、pdf-lib 遮罩重排并嵌入中文字体，开箱即用。',
    icon: Laptop,
  },
  {
    id: 'service',
    label: '本地高精度服务（模式 B · 预留）',
    description:
      '准备对接 PDFMathTranslate / BabelDOC 等自托管 REST 后端。当前仅提供配置项与 IPdfLayoutTranslator 适配层，选择后点击翻译会得到明确提示。',
    icon: Server,
  },
];

export function PdfSection() {
  const pdf = useSettingsStore((state) => state.settings.pdf);
  const update = useSettingsStore((state) => state.update);
  const saving = useSettingsStore((state) => state.status === 'saving');

  return (
    <div className="space-y-5">
      <InfoCallout>
        阶段 4 已实现内嵌 PDF.js 双语阅读器与模式 A 的完整本地流程：拖入本地 PDF 或从 Popup
        一键接管当前在线 PDF；阅读器支持左右对照（左原文 / 右原位译文页面）、原位叠加、公式/页眉页脚锁定与自动折行导出。
        模式 B 仅预留本地服务地址与接口适配层，具体后端协议尚未接入。
      </InfoCallout>

      <Card>
        <CardHeader
          icon={FileText}
          title="PDF 翻译模式"
          description="选择排版翻译的执行方式。本地模式不依赖任何外部排版服务。"
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="PDF 翻译模式">
            {LAYOUT_MODES.map((mode) => {
              const Icon = mode.icon;
              const selected = pdf.layoutMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={saving}
                  onClick={() => {
                    void update({ pdf: { layoutMode: mode.id } });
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
                      {mode.label}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-5 text-slate-500">
                      {mode.description}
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
          icon={Download}
          title="导出：纯译文单语原位排版 PDF"
          description="「下载译文 PDF」始终只导出译文页面：与原 PDF 页数、尺寸和版式相同，在原位置用译文替换原文文本区，保留图片、图表、公式；不包含原始页面或左右对照双页。原文仅作为遮罩下的底层数据保留，视觉上呈现为单语译文 PDF。"
        />
      </Card>

      <Card>
        <CardHeader
          icon={Server}
          title="本地高精度服务地址（模式 B · 预留）"
          description="仅保存本机配置；后续接入时由 Background 代理访问，不向第三方上报。"
        />
        <CardBody>
          <Field
            label="本地 HTTP API 地址"
            htmlFor="pdf-local-service-url"
            hint="默认 http://127.0.0.1:7860。当前版本仅预留配置与接口适配层，选择模式 B 后翻译会提示尚未接入具体后端；请使用模式 A 完成端到端流程。"
          >
            <TextInput
              id="pdf-local-service-url"
              type="url"
              value={pdf.localServiceUrl}
              disabled={saving}
              placeholder="http://127.0.0.1:7860"
              spellCheck={false}
              autoComplete="off"
              className="font-mono text-[13px]"
              onChange={(event) => {
                void update({ pdf: { localServiceUrl: event.target.value } });
              }}
            />
          </Field>
        </CardBody>
      </Card>
    </div>
  );
}
