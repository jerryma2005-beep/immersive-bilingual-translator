import { defineBackground } from 'wxt/utils/define-background';
import { registerMessageRouter } from '@/src/background/router';
import { initializeSettings } from '@/src/background/settings-service';
import { registerImageContextMenu } from '@/src/background/image-menu';

export default defineBackground(() => {
  // 监听器必须同步注册，避免 Service Worker 被唤醒时丢失消息。
  registerMessageRouter();
  registerImageContextMenu();
  void initializeSettings();
});
