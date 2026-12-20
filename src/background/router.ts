import { browser } from 'wxt/browser';
import type { Browser } from 'wxt/browser';
import type { RuntimeRequest } from '@/src/types/messages';
import { AppError } from '@/src/utils/errors';
import {
  parseRuntimeRequest,
  toErrorEnvelope,
} from '@/src/utils/messaging';
import {
  getExtensionVersion,
  getPublicSettings,
  getSettings,
  resetSettings,
  updatePublicSettings,
  updateSettings,
} from './settings-service';
import {
  cancelTranslation,
  testConfiguredEngine,
  translateTexts,
} from './translation-service';
import { fetchRemotePdf } from './pdf-fetch';
import { fetchYouTubeTimedtext } from './youtube-timedtext';
import { cancelImagePayload, translateImagePayload } from './image-service';

/**
 * 完整配置只允许来自扩展自身的页面（Popup / Options）。
 * 注意：open_in_tab 的 Options 也带 sender.tab，不能据此判断；应校验 sender 的扩展来源。
 */
function assertTrustedExtensionPage(sender: Browser.runtime.MessageSender): void {
  const extensionBase = browser.runtime.getURL('');
  const source = sender.url ?? sender.origin ?? '';
  if (sender.id !== browser.runtime.id || !source.startsWith(extensionBase)) {
    throw new AppError('FORBIDDEN', '该配置接口仅允许扩展页面访问');
  }
}

/** YouTube 字幕代理只接受 YouTube 页面中的 Content Script 调用。 */
function assertYouTubeContentSender(sender: Browser.runtime.MessageSender): void {
  const source = sender.url ?? sender.tab?.url ?? '';
  let hostname = '';
  try {
    hostname = new URL(source).hostname.toLowerCase();
  } catch {
    hostname = '';
  }
  if (hostname !== 'youtube.com' && !hostname.endsWith('.youtube.com')) {
    throw new AppError('FORBIDDEN', 'youtube/timedtext 仅允许 YouTube 页面调用');
  }
}

/** 图片翻译接口只允许普通网页 Content Script 调用（sender.tab + http/https 页面 URL）。 */
function assertWebPageSender(sender: Browser.runtime.MessageSender): void {
  const source = sender.url ?? sender.tab?.url ?? '';
  let protocol = '';
  try {
    protocol = new URL(source).protocol;
  } catch {
    protocol = '';
  }
  if (sender.tab?.id === undefined || (protocol !== 'http:' && protocol !== 'https:')) {
    throw new AppError('FORBIDDEN', 'image/translate 仅允许网页 Content Script 调用');
  }
}

async function handleRequest(
  request: RuntimeRequest,
  sender: Browser.runtime.MessageSender,
): Promise<unknown> {
  switch (request.type) {
    case 'app/ping': {
      const nonce = request.payload.nonce;
      if (typeof nonce !== 'string') {
        throw new AppError('INVALID_PAYLOAD', 'ping.nonce 必须是字符串');
      }
      return {
        nonce,
        receivedAt: Date.now(),
        version: getExtensionVersion(),
      };
    }
    case 'settings/get': {
      assertTrustedExtensionPage(sender);
      return getSettings();
    }
    case 'settings/update': {
      assertTrustedExtensionPage(sender);
      return updateSettings(request.payload.patch);
    }
    case 'settings/reset': {
      assertTrustedExtensionPage(sender);
      return resetSettings();
    }
    case 'settings/get-public': {
      return getPublicSettings();
    }
    case 'settings/update-public': {
      return updatePublicSettings(request.payload.patch);
    }
    case 'translation/translate': {
      return translateTexts(request.payload);
    }
    case 'translation/cancel': {
      return cancelTranslation(request.payload);
    }
    case 'engine/test': {
      assertTrustedExtensionPage(sender);
      return testConfiguredEngine(request.payload);
    }
    case 'pdf/fetch': {
      assertTrustedExtensionPage(sender);
      return fetchRemotePdf(request.payload);
    }
    case 'youtube/timedtext': {
      assertYouTubeContentSender(sender);
      return fetchYouTubeTimedtext(request.payload);
    }
    case 'image/translate': {
      assertWebPageSender(sender);
      return translateImagePayload(request.payload, sender.tab?.url ?? sender.url);
    }
    case 'image/cancel': {
      assertWebPageSender(sender);
      return cancelImagePayload(request.payload);
    }
    default: {
      throw new AppError('UNKNOWN_MESSAGE', '未知的消息类型');
    }
  }
}

/**
 * 注册唯一的 Background 消息路由。
 * 必须由 Background 入口同步调用，保证 Service Worker 冷启动也能收到事件。
 */
export function registerMessageRouter(): void {
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
    const request = parseRuntimeRequest(message);
    // 非本协议的广播消息直接忽略，不占用 sendResponse 通道。
    if (!request) return undefined;

    void handleRequest(request, sender).then(
      (data) => sendResponse({ ok: true, data }),
      (error: unknown) => sendResponse(toErrorEnvelope(error)),
    );
    // Chrome MV3：返回 true 表示稍后异步调用 sendResponse。
    return true;
  });
}
