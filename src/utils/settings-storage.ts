import { browser } from 'wxt/browser';
import { DEFAULT_SETTINGS } from '@/src/config/defaults';
import type { Settings, SettingsPatch } from '@/src/types';
import { mergeWithBase } from './merge';
import { normalizeSettings } from './normalize-settings';

export const SETTINGS_STORAGE_KEY = 'immersiveBilingual.settings';

export function createDefaultSettings(): Settings {
  return normalizeSettings(mergeWithBase(DEFAULT_SETTINGS, {}));
}

export async function readSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get(SETTINGS_STORAGE_KEY);
  return normalizeSettings(mergeWithBase(DEFAULT_SETTINGS, stored[SETTINGS_STORAGE_KEY]));
}

let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function persist(settings: Settings): Promise<Settings> {
  const normalized = normalizeSettings(settings);
  await browser.storage.local.set({ [SETTINGS_STORAGE_KEY]: normalized });
  return normalized;
}

/** 所有配置写入串行执行，避免快速输入时后写覆盖先写。 */
export function patchStoredSettings(patch: SettingsPatch): Promise<Settings> {
  return enqueueWrite(async () => {
    const current = await readSettings();
    return persist(mergeWithBase(current, patch));
  });
}

export function resetStoredSettings(): Promise<Settings> {
  return enqueueWrite(() => persist(createDefaultSettings()));
}

export function ensureStoredSettings(): Promise<Settings> {
  return enqueueWrite(async () => {
    const current = await readSettings();
    return persist(current);
  });
}
