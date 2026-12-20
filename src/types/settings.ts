import type { ImageOcrBackend, OcrLanguage } from './image';
import type { SubtitleOrder } from './youtube';

export type { SubtitleOrder } from './youtube';

/** 翻译内核标识：整个项目严格只允许这三个引擎。 */
export type EngineId = 'google' | 'microsoft' | 'deepseek';

/** bilingual = 原文 + 译文对照；translated = 仅显示译文。 */
export type DisplayMode = 'bilingual' | 'translated';

/** 译文视觉主题。 */
export type BilingualTheme = 'muted' | 'bar' | 'underline' | 'highlight' | 'blur';

export type SiteRuleMode = 'blacklist' | 'whitelist';
export type GoogleAuthMode = 'free' | 'official';
export type MicrosoftAuthMode = 'edge' | 'azure';
export type PdfLayoutMode = 'local' | 'service';
export type ImagePipeline = 'vision' | 'local-ocr';

export interface GoogleSettings {
  authMode: GoogleAuthMode;
  /** 仅官方 Cloud Translation 模式需要。 */
  apiKey: string;
}

export interface MicrosoftSettings {
  authMode: MicrosoftAuthMode;
  /** 仅 Azure Translator 模式需要。 */
  apiKey: string;
  /** Azure 资源区域，例如 eastasia；Edge 免 Key 模式忽略此项。 */
  region: string;
}

export interface DeepSeekSettings {
  apiKey: string;
  /** 默认 https://api.deepseek.com，可替换为自建中转。 */
  baseUrl: string;
  /** 默认 deepseek-flash（官方 API 指向 DeepSeek-V4.1-Flash-1214），也允许任意自定义 Model ID。 */
  model: string;
  /** 用户自定义翻译风格。 */
  systemPrompt: string;
}

export interface EngineSettings {
  google: GoogleSettings;
  microsoft: MicrosoftSettings;
  deepseek: DeepSeekSettings;
}

export interface TranslationSettings {
  engine: EngineId;
  sourceLang: string;
  targetLang: string;
  /** 队列最大并发数，限制在 1–10。 */
  concurrency: number;
  /** 单次批量打包的字符上限。 */
  batchCharLimit: number;
}

export interface StyleSettings {
  theme: BilingualTheme;
  translationColor: string;
  fontSize: number;
}

export interface ShortcutSettings {
  /** 切换全文双语/原文，例如 Alt+A。 */
  toggleBilingual: string;
  /** 漫画/图片翻译：在译图与原图对比之间切换，例如 Alt+I。 */
  toggleImageTranslation: string;
  /** 强制翻译整个页面，例如 Alt+W。 */
  translateFullPage: string;
  /** 悬停翻译使用的修饰键，例如 Control。 */
  hoverTranslate: string;
}

export interface SiteRuleSettings {
  mode: SiteRuleMode;
  /** 规范化后的 hostname，可带 *. 前缀；不含协议与路径。 */
  list: string[];
}

export interface PdfSettings {
  layoutMode: PdfLayoutMode;
  /** 模式 B：本地排版服务地址（PDFMathTranslate / BabelDOC 兼容适配）。 */
  localServiceUrl: string;
}

export interface YoutubeSettings {
  bilingualSubtitles: boolean;
  subtitleOrder: SubtitleOrder;
  fontSize: number;
  originalColor: string;
  translationColor: string;
  backgroundOpacity: number;
  /** 字幕层距离播放器底部的百分比偏移。 */
  offsetPercent: number;
}

export interface ImageSettings {
  pipeline: ImagePipeline;
  mangaMode: boolean;
  /** 漫画/图片译文强制横排（默认 false：根据 bbox 宽高比与 direction 自动判断横/竖排）。 */
  forceHorizontal: boolean;
  /** 管线 B：内置离线 Tesseract.js 或本地 HTTP OCR 后端。 */
  ocrBackend: ImageOcrBackend;
  /** 内置 Tesseract 加载的语言模型（eng / jpn / kor）。 */
  ocrLanguages: OcrLanguage[];
  /** 多模态 Vision 接口（OpenAI 兼容）；三字段留空时回退复用 DeepSeek 配置。 */
  visionBaseUrl: string;
  visionApiKey: string;
  visionModel: string;
  /** 管线 B：本地 OCR 服务地址（约定 POST /ocr，详见文档）。 */
  localOcrUrl: string;
}

/** 保存在 chrome.storage.local 的完整私有配置。 */
export interface Settings {
  version: number;
  displayMode: DisplayMode;
  translation: TranslationSettings;
  engines: EngineSettings;
  style: StyleSettings;
  shortcuts: ShortcutSettings;
  siteRules: SiteRuleSettings;
  pdf: PdfSettings;
  youtube: YoutubeSettings;
  image: ImageSettings;
}

/**
 * 可以下发给 Content Script / Popup 的公开配置。
 * 严禁把 API Key、systemPrompt、自定义 Endpoint 等私有字段放进来。
 */
export interface PublicSettings {
  version: number;
  displayMode: DisplayMode;
  translation: Pick<TranslationSettings, 'engine' | 'sourceLang' | 'targetLang'>;
  style: StyleSettings;
  shortcuts: ShortcutSettings;
  siteRules: SiteRuleSettings;
  image: Pick<ImageSettings, 'mangaMode' | 'forceHorizontal'>;
  /** 字幕样式都是非敏感字段，Content Script 需要完整下发给播放器内字幕层。 */
  youtube: YoutubeSettings;
}

export type DeepPartial<T> = T extends readonly unknown[]
  ? T
  : T extends object
    ? { [K in keyof T]?: DeepPartial<T[K]> }
    : T;

export type SettingsPatch = DeepPartial<Settings>;
export type PublicSettingsPatch = DeepPartial<PublicSettings>;
