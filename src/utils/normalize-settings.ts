import {
  DEFAULT_DEEPSEEK_BASE_URL,
  DEFAULT_DEEPSEEK_MODEL,
  DEFAULT_SETTINGS,
  DEFAULT_SYSTEM_PROMPT,
  LEGACY_OFFICIAL_DEEPSEEK_MODELS,
} from '@/src/config/defaults';
import {
  isBilingualTheme,
  isDisplayMode,
  isEngineId,
  isImageOcrBackend,
  isImagePipeline,
  isOcrLanguage,
  isSiteRuleMode,
  isSubtitleOrder,
} from '@/src/config/options';
import type { Settings } from '@/src/types';
import { normalizeSiteRule } from './site';

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeColor(value: string, fallback: string): string {
  const color = value.trim();
  return /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : fallback;
}

function isOfficialDeepSeekBaseUrl(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl);
    return url.protocol === 'https:' && url.hostname.toLowerCase() === 'api.deepseek.com';
  } catch {
    return false;
  }
}

/** 对合并后的配置做边界/枚举校正；不读写存储，是纯函数。 */
export function normalizeSettings(settings: Settings): Settings {
  const next = settings;
  const previousVersion = next.version;
  next.version = DEFAULT_SETTINGS.version;

  if (!isEngineId(next.translation.engine)) {
    next.translation.engine = DEFAULT_SETTINGS.translation.engine;
  }
  next.translation.sourceLang =
    next.translation.sourceLang.trim() || DEFAULT_SETTINGS.translation.sourceLang;
  next.translation.targetLang =
    next.translation.targetLang.trim() || DEFAULT_SETTINGS.translation.targetLang;
  next.translation.concurrency = Math.round(
    clamp(next.translation.concurrency, 1, 10, DEFAULT_SETTINGS.translation.concurrency),
  );
  next.translation.batchCharLimit = Math.round(
    clamp(next.translation.batchCharLimit, 200, 12000, DEFAULT_SETTINGS.translation.batchCharLimit),
  );

  if (!isDisplayMode(next.displayMode)) next.displayMode = DEFAULT_SETTINGS.displayMode;
  if (!isBilingualTheme(next.style.theme)) next.style.theme = DEFAULT_SETTINGS.style.theme;
  next.style.translationColor = normalizeColor(
    next.style.translationColor,
    DEFAULT_SETTINGS.style.translationColor,
  );
  next.style.fontSize = Math.round(
    clamp(next.style.fontSize, 12, 24, DEFAULT_SETTINGS.style.fontSize),
  );

  next.engines.google.apiKey = next.engines.google.apiKey.trim();
  if (next.engines.google.authMode !== 'free' && next.engines.google.authMode !== 'official') {
    next.engines.google.authMode = DEFAULT_SETTINGS.engines.google.authMode;
  }
  next.engines.microsoft.apiKey = next.engines.microsoft.apiKey.trim();
  next.engines.microsoft.region = next.engines.microsoft.region.trim();
  if (next.engines.microsoft.authMode !== 'edge' && next.engines.microsoft.authMode !== 'azure') {
    next.engines.microsoft.authMode = DEFAULT_SETTINGS.engines.microsoft.authMode;
  }
  next.engines.deepseek.apiKey = next.engines.deepseek.apiKey.trim();
  next.engines.deepseek.baseUrl =
    next.engines.deepseek.baseUrl.trim().replace(/\/+$/, '') || DEFAULT_DEEPSEEK_BASE_URL;
  next.engines.deepseek.model =
    next.engines.deepseek.model.trim() || DEFAULT_DEEPSEEK_MODEL;
  if (
    isOfficialDeepSeekBaseUrl(next.engines.deepseek.baseUrl) &&
    (LEGACY_OFFICIAL_DEEPSEEK_MODELS as readonly string[]).includes(
      next.engines.deepseek.model.toLowerCase(),
    )
  ) {
    // 页面展示名不是 API 的 model ID；官方旧别名/旧默认统一迁移到当前有效的 deepseek-flash。
    next.engines.deepseek.model = DEFAULT_DEEPSEEK_MODEL;
  }
  next.engines.deepseek.systemPrompt = next.engines.deepseek.systemPrompt.trim()
    ? next.engines.deepseek.systemPrompt
    : DEFAULT_SYSTEM_PROMPT;

  if (!isSiteRuleMode(next.siteRules.mode)) {
    next.siteRules.mode = DEFAULT_SETTINGS.siteRules.mode;
  }
  const rules = next.siteRules.list
    .filter((rule): rule is string => typeof rule === 'string')
    .map(normalizeSiteRule)
    .filter((rule): rule is string => rule !== null);
  next.siteRules.list = [...new Set(rules)].slice(0, 2000);
  // v1/v2 的旧默认是“黑名单”（空列表=全部自动翻译）；部分老用户的黑名单可能还有自定义条目。
  // v0.4.3 起统一迁移为“白名单 + 空列表”，确保更新后首次访问任何网站都不再自动翻译。
  // 旧黑名单条目是“排除”语义，不能直接搬进白名单作为“允许”项，因此迁移时清空；白名单用户保持原配置。
  if (previousVersion < 3 && next.siteRules.mode === 'blacklist') {
    next.siteRules.mode = 'whitelist';
    next.siteRules.list = [];
  }

  if (!isImagePipeline(next.image.pipeline)) {
    next.image.pipeline = DEFAULT_SETTINGS.image.pipeline;
  }
  if (!isImageOcrBackend(next.image.ocrBackend)) {
    next.image.ocrBackend = DEFAULT_SETTINGS.image.ocrBackend;
  }
  const ocrLanguages = Array.isArray(next.image.ocrLanguages)
    ? next.image.ocrLanguages.filter(isOcrLanguage)
    : [];
  const uniqueOcrLanguages = [...new Set(ocrLanguages)];
  next.image.ocrLanguages = uniqueOcrLanguages.length > 0
    ? uniqueOcrLanguages
    : [...DEFAULT_SETTINGS.image.ocrLanguages];
  if (typeof next.image.forceHorizontal !== 'boolean') {
    next.image.forceHorizontal = DEFAULT_SETTINGS.image.forceHorizontal;
  }
  next.image.visionBaseUrl = next.image.visionBaseUrl.trim().replace(/\/+$/, '');
  if (next.image.visionBaseUrl && !/^https?:\/\/\S+$/i.test(next.image.visionBaseUrl)) {
    next.image.visionBaseUrl = '';
  }
  next.image.visionApiKey = next.image.visionApiKey.trim();
  next.image.visionModel = next.image.visionModel.trim();
  const localOcrUrl = next.image.localOcrUrl.trim().replace(/\/+$/, '');
  next.image.localOcrUrl = /^https?:\/\/\S+$/i.test(localOcrUrl)
    ? localOcrUrl
    : DEFAULT_SETTINGS.image.localOcrUrl;
  if (typeof next.youtube.bilingualSubtitles !== 'boolean') {
    next.youtube.bilingualSubtitles = DEFAULT_SETTINGS.youtube.bilingualSubtitles;
  }
  if (!isSubtitleOrder(next.youtube.subtitleOrder)) {
    next.youtube.subtitleOrder = DEFAULT_SETTINGS.youtube.subtitleOrder;
  }
  next.youtube.originalColor = normalizeColor(
    next.youtube.originalColor,
    DEFAULT_SETTINGS.youtube.originalColor,
  );
  next.youtube.translationColor = normalizeColor(
    next.youtube.translationColor,
    DEFAULT_SETTINGS.youtube.translationColor,
  );
  next.youtube.fontSize = Math.round(
    clamp(next.youtube.fontSize, 12, 48, DEFAULT_SETTINGS.youtube.fontSize),
  );
  next.youtube.backgroundOpacity = clamp(
    next.youtube.backgroundOpacity,
    0,
    1,
    DEFAULT_SETTINGS.youtube.backgroundOpacity,
  );
  next.youtube.offsetPercent = clamp(
    next.youtube.offsetPercent,
    2,
    70,
    DEFAULT_SETTINGS.youtube.offsetPercent,
  );
  // v0.4.4 起 YouTube 双语字幕默认关闭，交由用户在 Options / Popup / 播放器「译」菜单显式开启。
  // 旧版本默认值为 true（无法区分用户是否主动开启），升级时统一关闭以确保不会自动发起字幕翻译。
  if (previousVersion < 4) {
    next.youtube.bilingualSubtitles = false;
  }
  if (next.pdf.layoutMode !== 'local' && next.pdf.layoutMode !== 'service') {
    next.pdf.layoutMode = DEFAULT_SETTINGS.pdf.layoutMode;
  }
  const serviceUrl = next.pdf.localServiceUrl.trim().replace(/\/+$/, '');
  next.pdf.localServiceUrl = /^https?:\/\/\S+$/i.test(serviceUrl)
    ? serviceUrl
    : DEFAULT_SETTINGS.pdf.localServiceUrl;
  return next;
}
