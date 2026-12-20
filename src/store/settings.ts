import { create } from 'zustand';
import type { Settings, SettingsPatch } from '@/src/types';
import { getErrorMessage } from '@/src/utils/errors';
import { mergeWithBase } from '@/src/utils/merge';
import { sendRuntimeMessage } from '@/src/utils/messaging';
import { createDefaultSettings } from '@/src/utils/settings-storage';

export type SettingsSaveStatus = 'idle' | 'loading' | 'ready' | 'saving' | 'saved' | 'error';

interface SettingsState {
  settings: Settings;
  hydrated: boolean;
  status: SettingsSaveStatus;
  error: string | null;
  lastSavedAt: number | null;
  revision: number;
  hydrate: () => Promise<void>;
  update: (patch: SettingsPatch) => Promise<void>;
  reset: () => Promise<void>;
}

/** Options 私有设置 store：包含 API Key，只允许存在扩展页面上下文中。 */
export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: createDefaultSettings(),
  hydrated: false,
  status: 'idle',
  error: null,
  lastSavedAt: null,
  revision: 0,

  hydrate: async () => {
    if (get().status === 'loading' || get().hydrated) return;
    set({ status: 'loading', error: null });
    try {
      const settings = await sendRuntimeMessage('settings/get', null);
      set({ settings, hydrated: true, status: 'ready' });
    } catch (error) {
      set({ status: 'error', error: getErrorMessage(error), hydrated: true });
    }
  },

  update: async (patch) => {
    const revision = get().revision + 1;
    // 乐观更新让输入框保持即时响应；后台按顺序合并并落盘。
    set((state) => ({
      settings: mergeWithBase(state.settings, patch),
      status: 'saving',
      error: null,
      revision,
    }));
    try {
      const saved = await sendRuntimeMessage('settings/update', { patch });
      if (get().revision !== revision) return;
      set({ settings: saved, status: 'saved', lastSavedAt: Date.now(), error: null });
    } catch (error) {
      if (get().revision !== revision) return;
      set({ status: 'error', error: getErrorMessage(error) });
    }
  },

  reset: async () => {
    const revision = get().revision + 1;
    set({ status: 'saving', error: null, revision });
    try {
      const settings = await sendRuntimeMessage('settings/reset', null);
      if (get().revision !== revision) return;
      set({ settings, status: 'saved', lastSavedAt: Date.now() });
    } catch (error) {
      if (get().revision !== revision) return;
      set({ status: 'error', error: getErrorMessage(error) });
    }
  },
}));
