import { create } from 'zustand';
import type { PublicSettings, PublicSettingsPatch } from '@/src/types';
import { getErrorMessage } from '@/src/utils/errors';
import { onRuntimeEvent, sendRuntimeMessage } from '@/src/utils/messaging';

export type PublicSettingsStatus = 'idle' | 'loading' | 'ready' | 'saving' | 'error';

interface PublicSettingsState {
  settings: PublicSettings | null;
  status: PublicSettingsStatus;
  error: string | null;
  hydrate: () => Promise<void>;
  update: (patch: PublicSettingsPatch) => Promise<boolean>;
}

/** Popup 与 Content Script 共用的公开配置 store（各自运行在独立 JS 上下文）。 */
export const usePublicSettingsStore = create<PublicSettingsState>((set, get) => ({
  settings: null,
  status: 'idle',
  error: null,

  hydrate: async () => {
    const current = get().status;
    if (current === 'loading' || current === 'saving' || current === 'ready') return;
    set({ status: 'loading', error: null });
    try {
      const settings = await sendRuntimeMessage('settings/get-public', null);
      set({ settings, status: 'ready' });
    } catch (error) {
      set({ status: 'error', error: getErrorMessage(error) });
    }
  },

  update: async (patch) => {
    set({ status: 'saving', error: null });
    try {
      const settings = await sendRuntimeMessage('settings/update-public', { patch });
      set({ settings, status: 'ready' });
      return true;
    } catch (error) {
      set({ status: 'error', error: getErrorMessage(error) });
      return false;
    }
  },
}));

/** 订阅后台广播的公开配置变化；返回清理函数。 */
export function subscribePublicSettings(): () => void {
  return onRuntimeEvent('settings/changed', (settings) => {
    usePublicSettingsStore.setState({ settings, status: 'ready', error: null });
  });
}
