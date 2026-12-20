import {
  isBilingualTheme,
  isDisplayMode,
  isEngineId,
  isSiteRuleMode,
  isSubtitleOrder,
} from '@/src/config/options';
import type {
  PublicSettings,
  PublicSettingsPatch,
  Settings,
  SettingsPatch,
} from '@/src/types';
import { isRecord } from '@/src/types/messages';
import { AppError } from './errors';
import { normalizeSiteRule } from './site';

/** 只挑选非敏感字段，任何 API Key / Prompt / Endpoint 都不会下发给前台。 */
export function toPublicSettings(settings: Settings): PublicSettings {
  return {
    version: settings.version,
    displayMode: settings.displayMode,
    translation: {
      engine: settings.translation.engine,
      sourceLang: settings.translation.sourceLang,
      targetLang: settings.translation.targetLang,
    },
    style: { ...settings.style },
    shortcuts: { ...settings.shortcuts },
    siteRules: {
      mode: settings.siteRules.mode,
      list: [...settings.siteRules.list],
    },
    image: {
      mangaMode: settings.image.mangaMode,
      forceHorizontal: settings.image.forceHorizontal,
    },
    youtube: { ...settings.youtube },
  };
}

const ALLOWED_PUBLIC_KEYS = new Set([
  'translation',
  'displayMode',
  'style',
  'shortcuts',
  'siteRules',
  'image',
  'youtube',
]);

function fail(message: string): never {
  throw new AppError('INVALID_PAYLOAD', message);
}

function readObject(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) fail(`${label} 必须是对象`);
  return value;
}

function readBoolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') fail(`${label} 必须是布尔值`);
  return value;
}

function readString(value: unknown, label: string, fallback?: string): string {
  if (value === undefined && fallback !== undefined) return fallback;
  if (typeof value !== 'string') fail(`${label} 必须是字符串`);
  return value;
}

function readNumber(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    fail(`${label} 必须是有限数字`);
  }
  return value;
}

/**
 * 公开更新通道的运行时白名单。
 * 即使有人伪造消息，也不能通过它改 API Key 或任意私有配置。
 */
export function sanitizePublicPatch(input: unknown): SettingsPatch {
  const patch = readObject(input, 'patch');
  for (const key of Object.keys(patch)) {
    if (!ALLOWED_PUBLIC_KEYS.has(key)) fail(`不支持的公开配置字段：${key}`);
  }

  const out: SettingsPatch = {};
  const draft = patch as PublicSettingsPatch;

  if (draft.translation !== undefined) {
    const src = readObject(draft.translation, 'translation');
    const translation: NonNullable<SettingsPatch['translation']> = {};
    if (src.engine !== undefined) {
      if (!isEngineId(src.engine)) fail('未知的翻译引擎');
      translation.engine = src.engine;
    }
    if (src.sourceLang !== undefined) {
      translation.sourceLang = readString(src.sourceLang, 'sourceLang').slice(0, 40);
    }
    if (src.targetLang !== undefined) {
      translation.targetLang = readString(src.targetLang, 'targetLang').slice(0, 40);
    }
    out.translation = translation;
  }

  if (draft.displayMode !== undefined) {
    if (!isDisplayMode(draft.displayMode)) fail('未知的显示模式');
    out.displayMode = draft.displayMode;
  }

  if (draft.style !== undefined) {
    const src = readObject(draft.style, 'style');
    const style: NonNullable<SettingsPatch['style']> = {};
    if (src.theme !== undefined) {
      if (!isBilingualTheme(src.theme)) fail('未知的双语主题');
      style.theme = src.theme;
    }
    if (src.translationColor !== undefined) {
      style.translationColor = readString(src.translationColor, 'translationColor');
    }
    if (src.fontSize !== undefined) style.fontSize = readNumber(src.fontSize, 'fontSize');
    out.style = style;
  }

  if (draft.shortcuts !== undefined) {
    const src = readObject(draft.shortcuts, 'shortcuts');
    const shortcuts: NonNullable<SettingsPatch['shortcuts']> = {};
    for (const key of [
      'toggleBilingual',
      'toggleImageTranslation',
      'translateFullPage',
      'hoverTranslate',
    ] as const) {
      if (src[key] !== undefined) shortcuts[key] = readString(src[key], key).slice(0, 64);
    }
    out.shortcuts = shortcuts;
  }

  if (draft.siteRules !== undefined) {
    const src = readObject(draft.siteRules, 'siteRules');
    const rules: NonNullable<SettingsPatch['siteRules']> = {};
    if (src.mode !== undefined) {
      if (!isSiteRuleMode(src.mode)) fail('未知的网站规则模式');
      rules.mode = src.mode;
    }
    if (src.list !== undefined) {
      if (!Array.isArray(src.list) || src.list.length > 2000) {
        fail('siteRules.list 必须是不超过 2000 项的数组');
      }
      const list: string[] = [];
      for (const item of src.list) {
        if (typeof item !== 'string' || item.length > 255) fail('网站规则必须是字符串');
        const normalized = normalizeSiteRule(item);
        if (normalized && !list.includes(normalized)) list.push(normalized);
      }
      rules.list = list;
    }
    out.siteRules = rules;
  }

  if (draft.image !== undefined) {
    const src = readObject(draft.image, 'image');
    const image: NonNullable<SettingsPatch['image']> = {};
    if (src.mangaMode !== undefined) {
      image.mangaMode = readBoolean(src.mangaMode, 'mangaMode');
    }
    if (src.forceHorizontal !== undefined) {
      image.forceHorizontal = readBoolean(src.forceHorizontal, 'forceHorizontal');
    }
    out.image = image;
  }

  if (draft.youtube !== undefined) {
    const src = readObject(draft.youtube, 'youtube');
    const youtube: NonNullable<SettingsPatch['youtube']> = {};
    if (src.bilingualSubtitles !== undefined) {
      youtube.bilingualSubtitles = readBoolean(
        src.bilingualSubtitles,
        'bilingualSubtitles',
      );
    }
    if (src.subtitleOrder !== undefined) {
      if (!isSubtitleOrder(src.subtitleOrder)) fail('未知的字幕主副行顺序');
      youtube.subtitleOrder = src.subtitleOrder;
    }
    if (src.fontSize !== undefined) {
      youtube.fontSize = readNumber(src.fontSize, 'youtube.fontSize');
    }
    if (src.originalColor !== undefined) {
      youtube.originalColor = readString(src.originalColor, 'originalColor').slice(0, 16);
    }
    if (src.translationColor !== undefined) {
      youtube.translationColor = readString(
        src.translationColor,
        'translationColor',
      ).slice(0, 16);
    }
    if (src.backgroundOpacity !== undefined) {
      youtube.backgroundOpacity = readNumber(
        src.backgroundOpacity,
        'youtube.backgroundOpacity',
      );
    }
    if (src.offsetPercent !== undefined) {
      youtube.offsetPercent = readNumber(src.offsetPercent, 'youtube.offsetPercent');
    }
    out.youtube = youtube;
  }

  return out;
}
