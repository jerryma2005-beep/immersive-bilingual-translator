import type { Settings } from '@/src/types';

// DeepSeek-V4.1-Flash-1214 是模型版本名；官方 API 的调用名是 deepseek-flash（始终指向最新 Flash）。
export const DEFAULT_DEEPSEEK_MODEL = 'deepseek-flash';
export const DEFAULT_DEEPSEEK_BASE_URL = 'https://api.deepseek.com';

/** 旧版本默认/已下线的官方别名；仅当 Base URL 仍是 api.deepseek.com 时自动迁移。 */
export const LEGACY_OFFICIAL_DEEPSEEK_MODELS = [
  'deepseek-v4.1-flash-1214',
  'deepseek-v4.1-flash-1017',
  'deepseek-chat',
  'deepseek-reasoner',
] as const;

export const DEFAULT_SYSTEM_PROMPT = [
  '你是一名严谨、自然的专业翻译引擎。',
  '请把用户提供的内容完整、准确地翻译成目标语言，保持原意、语气和格式。',
  '保留专有名词、代码、公式与占位符，不要添加原文没有的解释。',
  '只输出译文。',
].join('\n');

/** chrome.storage.local 中尚未写入配置时的基线值。 */
export const DEFAULT_SETTINGS: Settings = {
  version: 4,
  displayMode: 'bilingual',
  translation: {
    engine: 'google',
    sourceLang: 'auto',
    targetLang: 'zh-CN',
    concurrency: 4,
    batchCharLimit: 3000,
  },
  engines: {
    google: {
      authMode: 'free',
      apiKey: '',
    },
    microsoft: {
      authMode: 'edge',
      apiKey: '',
      region: '',
    },
    deepseek: {
      apiKey: '',
      baseUrl: DEFAULT_DEEPSEEK_BASE_URL,
      model: DEFAULT_DEEPSEEK_MODEL,
      systemPrompt: DEFAULT_SYSTEM_PROMPT,
    },
  },
  style: {
    theme: 'muted',
    translationColor: '#64748b',
    fontSize: 15,
  },
  shortcuts: {
    toggleBilingual: 'Alt+A',
    toggleImageTranslation: 'Alt+I',
    translateFullPage: 'Alt+W',
    hoverTranslate: 'Control',
  },
  siteRules: {
    // 默认不自动翻译任何网站：用户需要在 Popup 或悬浮球面板中显式启用当前网站（写入白名单）。
    mode: 'whitelist',
    list: [],
  },
  pdf: {
    layoutMode: 'local',
    localServiceUrl: 'http://127.0.0.1:7860',
  },
  youtube: {
    bilingualSubtitles: false,
    subtitleOrder: 'original-first',
    fontSize: 20,
    originalColor: '#ffffff',
    translationColor: '#fde68a',
    backgroundOpacity: 0.55,
    offsetPercent: 12,
  },
  image: {
    pipeline: 'vision',
    mangaMode: false,
    forceHorizontal: false,
    ocrBackend: 'tesseract',
    ocrLanguages: ['eng', 'jpn', 'kor'],
    visionBaseUrl: '',
    visionApiKey: '',
    visionModel: '',
    localOcrUrl: 'http://127.0.0.1:8000',
  },
};
