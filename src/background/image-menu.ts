import { browser } from 'wxt/browser';
import { getErrorMessage } from '@/src/utils/errors';
import { sendTabMessage } from '@/src/utils/messaging';

export const IMAGE_MENU_ID = 'my-immersive-translate-image';
export const PAGE_MENU_ID = 'my-immersive-translate-page';

async function ensureImageMenu(): Promise<void> {
  try {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
      id: IMAGE_MENU_ID,
      title: '翻译此图片',
      contexts: ['image'],
    });
    browser.contextMenus.create({
      id: PAGE_MENU_ID,
      title: '翻译此页面 / 恢复原文',
      contexts: ['page'],
    });
  } catch (error) {
    console.warn('[context-menu] 注册右键菜单失败：', getErrorMessage(error));
  }
}

/** 顶层同步注册右键菜单与点击监听：图片翻译，以及当前页面翻译会话的切换（不记录站点名单）。 */
export function registerContextMenus(): void {
  browser.runtime.onInstalled.addListener(() => {
    void ensureImageMenu();
  });
  browser.runtime.onStartup.addListener(() => {
    void ensureImageMenu();
  });
  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (tab?.id === undefined) return;
    if (info.menuItemId === IMAGE_MENU_ID && info.srcUrl) {
      void sendTabMessage(tab.id, 'image/translate-src', { srcUrl: info.srcUrl }).catch((error: unknown) => {
        console.warn('[image-menu] 无法通知页面翻译图片：', getErrorMessage(error));
      });
      return;
    }
    if (info.menuItemId === PAGE_MENU_ID) {
      void sendTabMessage(tab.id, 'translation/toggle-page', null).catch((error: unknown) => {
        console.warn('[image-menu] 无法切换当前页面翻译：', getErrorMessage(error));
      });
    }
  });
}
