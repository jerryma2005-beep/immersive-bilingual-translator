import { create } from 'zustand';

interface PageSessionState {
  /** 当前页是否处于双语模式（本地会话，不写入配置；每次加载默认关闭，由用户手动开启）。 */
  enabled: boolean;
  paused: boolean;
  /** 强制整页模式：忽略正文根节点扫描整页；关闭后恢复视口懒加载。 */
  forceFullPage: boolean;
  setEnabled: (enabled: boolean) => void;
  setPaused: (paused: boolean) => void;
  setForceFullPage: (enabled: boolean) => void;
  toggleEnabled: () => void;
  toggleForceFullPage: () => void;
}

/** Content Script 当前页面的会话状态：悬浮球、快捷键共享。 */
export const usePageSessionStore = create<PageSessionState>((set) => ({
  enabled: false,
  paused: false,
  forceFullPage: false,
  setEnabled: (enabled) => set({ enabled }),
  setPaused: (paused) => set({ paused }),
  setForceFullPage: (forceFullPage) => set({ forceFullPage }),
  toggleEnabled: () => set((state) => ({ enabled: !state.enabled, paused: false })),
  toggleForceFullPage: () =>
    set((state) =>
      state.forceFullPage
        ? { forceFullPage: false }
        : { forceFullPage: true, enabled: true, paused: false },
    ),
}));
