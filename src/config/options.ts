import type {
  BilingualTheme,
  DisplayMode,
  EngineId,
  ImageOcrBackend,
  ImagePipeline,
  OcrLanguage,
  SiteRuleMode,
  SubtitleOrder,
} from '@/src/types';

export interface EngineOption {
  id: EngineId;
  name: string;
  shortName: string;
  description: string;
  badge: string;
}

export const ENGINE_IDS: readonly EngineId[] = ['google', 'microsoft', 'deepseek'];

export const ENGINE_OPTIONS: readonly EngineOption[] = [
  {
    id: 'google',
    name: 'Google 翻译',
    shortName: 'Google',
    description: '免 Key 网页接口，也可切换为官方 Cloud Translation API。',
    badge: '免 Key 可用',
  },
  {
    id: 'microsoft',
    name: 'Microsoft 翻译',
    shortName: 'Microsoft',
    description: '复用 Edge 翻译鉴权，或使用 Azure Translator 官方 Key。',
    badge: '免 Key 可用',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek 翻译',
    shortName: 'DeepSeek',
    description: '自有 API Key，OpenAI 兼容协议，长文批量翻译更自然。',
    badge: 'BYOK',
  },
];

export function isEngineId(value: unknown): value is EngineId {
  return typeof value === 'string' && (ENGINE_IDS as readonly string[]).includes(value);
}

export function getEngineOption(id: EngineId): EngineOption {
  return ENGINE_OPTIONS.find((option) => option.id === id) ?? ENGINE_OPTIONS[0]!;
}

export interface ThemeOption {
  id: BilingualTheme;
  label: string;
  description: string;
}

export const THEME_OPTIONS: readonly ThemeOption[] = [
  { id: 'muted', label: '弱化灰字', description: '低对比度译文，视觉更安静' },
  { id: 'bar', label: '左竖线引用', description: '引用块样式，层次清晰' },
  { id: 'underline', label: '虚线下划线', description: '区分原文与译文的轻量标记' },
  { id: 'highlight', label: '高亮背景', description: '像荧光笔一样醒目标记' },
  { id: 'blur', label: '悬停显示', description: '默认模糊，鼠标悬停时清晰' },
];

export const BILINGUAL_THEME_IDS: readonly BilingualTheme[] = THEME_OPTIONS.map(
  (theme) => theme.id,
);

export function isBilingualTheme(value: unknown): value is BilingualTheme {
  return (
    typeof value === 'string' &&
    (BILINGUAL_THEME_IDS as readonly string[]).includes(value)
  );
}

export const DISPLAY_MODE_OPTIONS: readonly {
  id: DisplayMode;
  label: string;
  description: string;
}[] = [
  { id: 'bilingual', label: '双语对照', description: '原文下方紧跟译文' },
  { id: 'translated', label: '仅译文', description: '隐藏原文，专注阅读译文' },
];

export function isDisplayMode(value: unknown): value is DisplayMode {
  return value === 'bilingual' || value === 'translated';
}

export function isSiteRuleMode(value: unknown): value is SiteRuleMode {
  return value === 'blacklist' || value === 'whitelist';
}

export function isImagePipeline(value: unknown): value is ImagePipeline {
  return value === 'vision' || value === 'local-ocr';
}

export const OCR_LANGUAGE_OPTIONS: readonly { id: OcrLanguage; label: string }[] = [
  { id: 'eng', label: 'English' },
  { id: 'jpn', label: '日本語' },
  { id: 'kor', label: '한국어' },
];

export function isOcrLanguage(value: unknown): value is OcrLanguage {
  return value === 'eng' || value === 'jpn' || value === 'kor';
}

export function isImageOcrBackend(value: unknown): value is ImageOcrBackend {
  return value === 'tesseract' || value === 'local';
}

export function isSubtitleOrder(value: unknown): value is SubtitleOrder {
  return value === 'original-first' || value === 'translation-first';
}

export const DEEPSEEK_MODEL_PRESETS: readonly string[] = [
  // 官方 API 文档（2026-12）：deepseek-flash 现指向 DeepSeek-V4.1-Flash-1214；
  // deepseek-v4-flash 是即将下线的旧名（当前仍路由到最新 Flash）；deepseek-chat/reasoner 已停用。
  'deepseek-flash',
  'deepseek-v4-pro',
  'deepseek-v4-flash',
];
