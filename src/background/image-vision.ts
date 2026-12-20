import { buildVisionPrompt, parseVisionBlocks } from '@/src/core/image/vision';
import { isRecord } from '@/src/types/messages';
import type { Settings } from '@/src/types/settings';
import type { ImageTextBlock } from '@/src/types/image';
import { AppError, getErrorMessage } from '@/src/utils/errors';

export interface VisionRequest {
  imageDataUrl: string;
  imageHeightOverWidth: number;
  targetLang: string;
  mangaMode: boolean;
  settings: Settings;
  signal: AbortSignal;
}

interface VisionChatResponse {
  choices?: { message?: { content?: unknown } }[];
}

function resolveVisionConfig(settings: Settings): {
  endpoint: string;
  apiKey: string;
  model: string;
} {
  const baseUrl =
    settings.image.visionBaseUrl.trim() || settings.engines.deepseek.baseUrl.trim();
  const apiKey =
    settings.image.visionApiKey.trim() || settings.engines.deepseek.apiKey.trim();
  const model = settings.image.visionModel.trim() || settings.engines.deepseek.model.trim();
  if (!baseUrl) {
    throw new AppError('IMAGE_FAILED', '尚未配置 Vision 接口地址（可在 Options → 图片与漫画翻译中填写）');
  }
  if (!apiKey) {
    throw new AppError(
      'IMAGE_FAILED',
      '尚未配置 Vision API Key：请在 Options → 图片与漫画翻译中填写，或先配置 DeepSeek API Key 复用其接口',
    );
  }
  if (!model) throw new AppError('IMAGE_FAILED', '尚未配置 Vision 模型名称');
  let endpoint: string;
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw new Error('protocol');
    }
    const base = baseUrl.replace(/\/+$/, '');
    endpoint = /\/chat\/completions$/i.test(base)
      ? base
      : /\/v1$/i.test(base)
        ? `${base}/chat/completions`
        : `${base}/v1/chat/completions`;
  } catch {
    throw new AppError('IMAGE_FAILED', 'Vision 接口地址必须以 http:// 或 https:// 开头');
  }
  return { endpoint, apiKey, model };
}

function extractContent(data: VisionChatResponse): string | null {
  const content = data.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    const joined = content
      .map((part) =>
        isRecord(part) && typeof part.text === 'string' ? part.text : '',
      )
      .join('');
    return joined || null;
  }
  return null;
}

/**
 * 管线 A：Background 调用 OpenAI Vision 兼容接口，附带图片 data URL 与严格 JSON 输出提示词。
 * API Key 只来自本机设置；不写日志、不回传。返回解析校验后的文字块（含译文）。
 */
export async function callVisionModel(
  request: VisionRequest,
): Promise<{ blocks: ImageTextBlock[]; model: string }> {
  const { endpoint, apiKey, model } = resolveVisionConfig(request.settings);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  const abort = (): void => controller.abort();
  request.signal.addEventListener('abort', abort, { once: true });
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: false,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content: '你是图片文字识别与翻译引擎，只按用户要求的 JSON 数组格式输出结果。',
          },
          {
            role: 'user',
            content: [
              { type: 'text', text: buildVisionPrompt(request.targetLang, request.mangaMode) },
              { type: 'image_url', image_url: { url: request.imageDataUrl } },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (request.signal.aborted) throw new AppError('CANCELLED', '图片翻译已取消');
    const reason = getErrorMessage(error);
    throw new AppError(
      'IMAGE_FAILED',
      /abort|timeout/i.test(reason) ? 'Vision 请求超时（90 秒）' : `Vision 请求失败：${reason}`,
    );
  } finally {
    clearTimeout(timer);
    request.signal.removeEventListener('abort', abort);
  }
  if (!response.ok) {
    let detail = '';
    try {
      detail = (await response.text()).slice(0, 240);
    } catch {
      detail = '';
    }
    const authHint = response.status === 401 || response.status === 403
      ? '（请检查 Vision API Key / 权限）'
      : '';
    throw new AppError(
      'IMAGE_FAILED',
      `Vision 请求失败：HTTP ${response.status}${authHint}${detail ? ` · ${detail}` : ''}`,
    );
  }
  let data: VisionChatResponse;
  try {
    data = (await response.json()) as VisionChatResponse;
  } catch {
    throw new AppError('IMAGE_FAILED', 'Vision 返回了无法解析的响应');
  }
  const content = extractContent(data);
  if (!content) throw new AppError('IMAGE_FAILED', 'Vision 响应中没有 choices[0].message.content');
  let blocks: ImageTextBlock[];
  try {
    blocks = parseVisionBlocks(content, request.imageHeightOverWidth);
  } catch (error) {
    throw new AppError('IMAGE_FAILED', getErrorMessage(error));
  }
  return { blocks, model };
}
