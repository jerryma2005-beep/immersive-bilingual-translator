import { browser } from 'wxt/browser';
import { getErrorMessage } from '@/src/utils/errors';
import { sendTabMessage } from '@/src/utils/messaging';

export const IMAGE_MENU_ID = 'my-immersive-translate-image';

async function ensureImageMenu(): Promise<void> {
  try {
    await browser.contextMenus.removeAll();
    browser.contextMenus.create({
      id: IMAGE_MENU_ID,
      title: '翻译此图片',
      contexts: ['image'],
    });
  } catch (error) {
    console.warn('[image-menu] 注册右键菜单失败：', getErrorMessage(error));
  }
}

/** 顶层同步注册右键菜单与点击监听；点击后由当前标签页 Content Script 定位 <img> 并触发翻译。 */
export function registerImageContextMenu(): void {
  browser.runtime.onInstalled.addListener(() => {
    void ensureImageMenu();
  });
  browser.runtime.onStartup.addListener(() => {
    void ensureImageMenu();
  });
  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== IMAGE_MENU_ID || !info.srcUrl || tab?.id === undefined) return;
    void sendTabMessage(tab.id, 'image/translate-src', { srcUrl: info.srcUrl }).catch((error: unknown) => {
      console.warn('[image-menu] 无法通知页面翻译图片：', getErrorMessage(error));
    });
  });
}
