import { ScanText, Sparkles } from 'lucide-react';
import { Field } from '@/src/components/ui/Field';
import { PasswordInput, TextInput } from '@/src/components/ui/Inputs';
import { SegmentedControl } from '@/src/components/ui/SegmentedControl';
import { OCR_LANGUAGE_OPTIONS } from '@/src/config/options';
import type { ImageOcrBackend, ImagePipeline, ImageSettings, OcrLanguage } from '@/src/types';
import { cn } from '@/src/utils/cn';

const PIPELINES: readonly {
  id: ImagePipeline;
  label: string;
  description: string;
  icon: typeof Sparkles;
}[] = [
  {
    id: 'vision',
    label: '管线 A · 多模态 Vision',
    description:
      '一次请求完成识别与翻译，直接返回带 bbox 的 JSON 文字块；适合信息图、复杂排版与漫画。兼容 OpenAI Vision 格式接口。',
    icon: Sparkles,
  },
  {
    id: 'local-ocr',
    label: '管线 B · 本地 OCR + 三引擎翻译',
    description:
      '先在本地提取文字块与坐标，再交给已配置的 Google / Microsoft / DeepSeek 内核翻译（漫画模式自动使用二次元/拟声词提示词）。',
    icon: ScanText,
  },
];

const OCR_BACKENDS: readonly { value: ImageOcrBackend; label: string }[] = [
  { value: 'tesseract', label: '内置离线 Tesseract.js' },
  { value: 'local', label: '本地 HTTP OCR 后端' },
];

interface ImagePipelineFieldsProps {
  image: ImageSettings;
  patch: (next: Partial<ImageSettings>) => void;
}

/** Options「识别与翻译管线」字段：Vision / 本地 OCR 两种管线与各自的连接/语言设置。 */
export function ImagePipelineFields({ image, patch }: ImagePipelineFieldsProps) {
  const toggleLanguage = (language: OcrLanguage): void => {
    const selected = new Set(image.ocrLanguages);
    if (selected.has(language)) selected.delete(language);
    else selected.add(language);
    if (selected.size === 0) return;
    patch({
      ocrLanguages: OCR_LANGUAGE_OPTIONS.map((option) => option.id).filter((id) =>
        selected.has(id),
      ),
    });
  };
  return (
    <>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="图片翻译管线">
            {PIPELINES.map((pipeline) => {
              const Icon = pipeline.icon;
              const selected = image.pipeline === pipeline.id;
              return (
                <button
                  key={pipeline.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => patch({ pipeline: pipeline.id })}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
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
                      {pipeline.label}
                    </span>
                    <span className="mt-0.5 block text-[11.5px] leading-5 text-slate-500">
                      {pipeline.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {image.pipeline === 'vision' ? (
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Vision API Base URL"
                  htmlFor="image-vision-base-url"
                  hint="OpenAI 兼容地址（自动补全 /chat/completions）；留空复用 DeepSeek Base URL。"
                >
                  <TextInput
                    id="image-vision-base-url"
                    value={image.visionBaseUrl}
                    placeholder="例如 https://api.example.com/v1"
                    onChange={(event) => patch({ visionBaseUrl: event.target.value })}
                  />
                </Field>
                <Field
                  label="Vision Model"
                  htmlFor="image-vision-model"
                  hint="需支持图像输入（image_url）；留空复用 DeepSeek 模型名。"
                >
                  <TextInput
                    id="image-vision-model"
                    value={image.visionModel}
                    placeholder="例如 gpt-4o-mini / 多模态模型 ID"
                    onChange={(event) => patch({ visionModel: event.target.value })}
                  />
                </Field>
              </div>
              <Field
                label="Vision API Key"
                htmlFor="image-vision-api-key"
                hint="仅保存在本机 chrome.storage.local，只在 Background 请求 Vision 时作为 Authorization 使用；留空复用 DeepSeek API Key。"
              >
                <PasswordInput
                  id="image-vision-api-key"
                  value={image.visionApiKey}
                  placeholder="留空复用 DeepSeek API Key"
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => patch({ visionApiKey: event.target.value })}
                />
              </Field>
              <p className="rounded-xl border border-amber-100 bg-amber-50/70 px-3.5 py-2.5 text-[11.5px] leading-5 text-amber-800">
                复用 DeepSeek 配置时，请确认所选模型/端点支持 OpenAI Vision 图像输入；否则请填写独立的多模态端点与模型。
                模型输出必须为严格 JSON 数组（bbox 为归一化 [ymin,xmin,ymax,xmax]），不符合格式时会显示可读错误。
              </p>
            </div>
          ) : (
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <Field
                label="本地 OCR 来源"
                hint="内置 Tesseract.js 完全离线；本地 HTTP 后端只在你的电脑上运行，由 Background 代理请求。"
              >
                <SegmentedControl
                  value={image.ocrBackend}
                  options={OCR_BACKENDS}
                  ariaLabel="本地 OCR 来源"
                  onChange={(ocrBackend) => patch({ ocrBackend })}
                />
              </Field>

              {image.ocrBackend === 'tesseract' ? (
                <div>
                  <div className="mb-2 text-[12.5px] font-medium text-slate-700">离线识别语言</div>
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Tesseract OCR 语言">
                    {OCR_LANGUAGE_OPTIONS.map((option) => {
                      const selected = image.ocrLanguages.includes(option.id);
                      return (
                        <button
                          key={option.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleLanguage(option.id)}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40',
                            selected
                              ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300',
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'h-1.5 w-1.5 rounded-full',
                              selected ? 'bg-indigo-500' : 'bg-slate-300',
                            )}
                          />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11.5px] leading-5 text-slate-400">
                    已至少选择一种语言。模型（eng / jpn / kor）与 WASM 均随扩展离线打包，不访问 CDN；首次识别加载模型可能稍慢。
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <Field
                    label="本地 OCR 服务地址"
                    htmlFor="image-local-ocr-url"
                    hint="Background 会 POST {地址}/ocr（JSON：image base64、mimeType、width、height、languages、manga），响应需为 { blocks: [{ bbox, text, direction? }], width?, height? }。"
                  >
                    <TextInput
                      id="image-local-ocr-url"
                      value={image.localOcrUrl}
                      placeholder="http://127.0.0.1:8000"
                      onChange={(event) => patch({ localOcrUrl: event.target.value })}
                    />
                  </Field>
                  <p className="text-[11.5px] leading-5 text-slate-400">
                    可由 PaddleOCR / manga-image-translator 等本地服务外包一层简单的 JSON 适配器；插件不依赖该服务即可使用选项内的离线 Tesseract。
                    返回的 bbox 支持归一化 [ymin,xmin,ymax,xmax] 或像素 {'{x0,y0,x1,y1}'}。
                  </p>
                </div>
              )}
            </div>
          )}
    </>
  );
}
