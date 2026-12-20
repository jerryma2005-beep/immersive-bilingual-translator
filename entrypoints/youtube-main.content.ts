import { defineContentScript } from 'wxt/utils/define-content-script';
import { bootYouTubeMainWorld } from '@/src/core/youtube/main-world';

/**
 * 轻量 MAIN world 桥接：只读取 YouTube 播放器数据与页面自身网络响应，不发起网络请求、不接触密钥。
 * 通过 window.postMessage 把轨道列表与 timedtext 原始文本交给隔离世界。
 */
export default defineContentScript({
  matches: ['*://*.youtube.com/*'],
  world: 'MAIN',
  runAt: 'document_start',
  main() {
    bootYouTubeMainWorld();
  },
});
