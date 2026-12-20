import { browser } from 'wxt/browser';
import type { PublicSettings, Settings, SettingsPatch } from '@/src/types';
import { isRecord } from '@/src/types/messages';
import { AppError, getErrorMessage } from '@/src/utils/errors';
import { broadcastRuntimeEvent } from '@/src/utils/messaging';
import {
  sanitizePublicPatch,
  toPublicSettings,
} from '@/src/utils/public-settings';
import {
  ensureStoredSettings,
  patchStoredSettings,
  readSettings,
  resetStoredSettings,
} from '@/src/utils/settings-storage';

async function runStorageTask<T>(label: string, task: () => Promise<T>): Promise<T> {
  try {
    return await task();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError('STORAGE_ERROR', `${label}失败：${getErrorMessage(error)}`);
  }
}

async function notifyPublicSettingsChanged(settings: Settings): Promise<void> {
  try {
    await broadcastRuntimeEvent('settings/changed', toPublicSettings(settings));
  } catch (error) {
    // 广播失败不应影响配置已经成功落盘；仅记录错误信息，绝不记录配置内容。
    console.warn('[settings] 无法通知所有标签页：', getErrorMessage(error));
  }
}

export function getSettings(): Promise<Settings> {
  return runStorageTask('读取配置', readSettings);
}

export function getPublicSettings(): Promise<PublicSettings> {
  return getSettings().then(toPublicSettings);
}

export async function updateSettings(patch: SettingsPatch): Promise<Settings> {
  if (!isRecord(patch)) throw new AppError('INVALID_PAYLOAD', '配置补丁必须是对象');
  const saved = await runStorageTask('保存配置', () => patchStoredSettings(patch));
  await notifyPublicSettingsChanged(saved);
  return saved;
}

export async function updatePublicSettings(patch: unknown): Promise<PublicSettings> {
  const safePatch = sanitizePublicPatch(patch);
  const saved = await runStorageTask('保存公开配置', () => patchStoredSettings(safePatch));
  await notifyPublicSettingsChanged(saved);
  return toPublicSettings(saved);
}

export async function resetSettings(): Promise<Settings> {
  const saved = await runStorageTask('重置配置', resetStoredSettings);
  await notifyPublicSettingsChanged(saved);
  return saved;
}

export async function initializeSettings(): Promise<void> {
  try {
    await ensureStoredSettings();
  } catch (error) {
    console.warn('[settings] 初始化默认配置失败：', getErrorMessage(error));
  }
}

export function getExtensionVersion(): string {
  return browser.runtime.getManifest().version;
}
