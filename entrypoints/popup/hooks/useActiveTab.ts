import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

export interface ActiveTabInfo {
  tabId: number | null;
  hostname: string | null;
  url: string | null;
  supported: boolean;
  loading: boolean;
}

/** 读取当前活动标签页的 hostname；仅 http/https 页面允许注入翻译 UI。 */
export function useActiveTab(): ActiveTabInfo {
  const [info, setInfo] = useState<ActiveTabInfo>({
    tabId: null,
    hostname: null,
    url: null,
    supported: false,
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;
    void browser.tabs
      .query({ active: true, currentWindow: true })
      .then(([tab]) => {
        if (cancelled) return;
        let hostname: string | null = null;
        let supported = false;
        if (tab?.url) {
          try {
            const url = new URL(tab.url);
            supported = url.protocol === 'http:' || url.protocol === 'https:';
            if (supported) hostname = url.hostname.toLowerCase();
          } catch {
            supported = false;
          }
        }
        setInfo({
          tabId: tab?.id ?? null,
          hostname,
          url: tab?.url ?? null,
          supported,
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setInfo({ tabId: null, hostname: null, url: null, supported: false, loading: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return info;
}
