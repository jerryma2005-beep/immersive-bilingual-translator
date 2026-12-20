import { useEffect } from 'react';
import {
  CircleAlert,
  FileText,
  LoaderCircle,
  Settings2,
  ShieldCheck,
} from 'lucide-react';
import { browser } from 'wxt/browser';
import { BrandMark } from '@/src/components/BrandMark';
import { Button } from '@/src/components/ui/Button';
import { isYouTubeHost } from '@/src/core/youtube/url';
import { getErrorMessage } from '@/src/utils/errors';
import { isHostAllowed, setHostEnabled } from '@/src/utils/site';
import {
  subscribePublicSettings,
  usePublicSettingsStore,
} from '@/src/store/public-settings';
import { DisplayModePicker } from './components/DisplayModePicker';
import { EngineSelector } from './components/EngineSelector';
import { SiteToggleCard } from './components/SiteToggleCard';
import { YoutubeDownloadCard } from './components/YoutubeDownloadCard';
import { MangaModeCard } from './components/MangaModeCard';
import { useActiveTab } from './hooks/useActiveTab';

function PopupHeader() {
  return (
    <header className="relative overflow-hidden bg-[#0e1320] px-5 pb-4 pt-3.5 text-white">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-20 h-44 w-44 rounded-full bg-indigo-500/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-20 left-16 h-32 w-32 rounded-full bg-teal-400/15 blur-3xl"
      />
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <BrandMark size="sm" />
          <div>
            <div className="text-[14px] font-semibold tracking-tight">沉浸式翻译</div>
            <div className="mt-0.5 text-[10.5px] text-slate-400">双语对照 · 个人自用</div>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-2 py-1 text-[10px] font-medium text-emerald-300">
          <ShieldCheck size={11} />
          本地模式
        </span>
      </div>
    </header>
  );
}

export function App() {
  const settings = usePublicSettingsStore((state) => state.settings);
  const status = usePublicSettingsStore((state) => state.status);
  const error = usePublicSettingsStore((state) => state.error);
  const hydrate = usePublicSettingsStore((state) => state.hydrate);
  const update = usePublicSettingsStore((state) => state.update);
  const tab = useActiveTab();
  const version = browser.runtime.getManifest().version;

  useEffect(() => {
    void hydrate();
    return subscribePublicSettings();
  }, [hydrate]);

  if (!settings) {
    const failed = status === 'error';
    return (
      <div className="flex w-[380px] flex-col items-center justify-center px-8 py-12 text-center">
        <BrandMark size="lg" />
        {failed ? (
          <>
            <CircleAlert size={20} className="mt-4 text-red-500" />
            <p className="mt-2 text-[13px] font-medium text-slate-800">无法读取本地配置</p>
            <p className="mt-1 text-[11.5px] leading-5 text-slate-500">{error}</p>
            <Button
              size="sm"
              variant="primary"
              className="mt-4"
              onClick={() => {
                void hydrate();
              }}
            >
              重新读取
            </Button>
          </>
        ) : (
          <>
            <LoaderCircle size={18} className="mt-5 animate-spin text-indigo-500" />
            <p className="mt-3 text-xs text-slate-500">正在读取本机配置…</p>
          </>
        )}
      </div>
    );
  }

  const busy = status === 'saving';
  const siteEnabled = tab.hostname ? isHostAllowed(settings.siteRules, tab.hostname) : false;

  const toggleSite = (enabled: boolean) => {
    if (!tab.hostname) return;
    void update({ siteRules: setHostEnabled(settings.siteRules, tab.hostname, enabled) });
  };

  const openPdfViewer = () => {
    const baseUrl = browser.runtime.getURL('/pdf-viewer.html');
    const url = tab.supported && tab.url
      ? `${baseUrl}?url=${encodeURIComponent(tab.url)}`
      : baseUrl;
    void browser.tabs.create({ url }).then(() => window.close());
  };

  return (
    <div className="w-[380px] bg-[#f4f4ef] font-sans text-slate-900">
      <PopupHeader />
      <main className="space-y-3 px-4 pb-3 pt-3.5">
        <SiteToggleCard
          hostname={tab.hostname}
          supported={tab.supported}
          loadingTab={tab.loading}
          checked={siteEnabled}
          busy={busy}
          onCheckedChange={toggleSite}
        />

        <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-slate-800">翻译引擎</h2>
            <span className="text-[10.5px] text-slate-400">全局默认</span>
          </div>
          <EngineSelector
            value={settings.translation.engine}
            disabled={busy}
            onChange={(engine) => {
              void update({ translation: { engine } });
            }}
          />
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-slate-800">PDF 双语阅读器</h2>
            <span className="text-[10.5px] text-slate-400">阶段 4 · 本地排版</span>
          </div>
          <Button
            size="md"
            variant="secondary"
            className="w-full justify-center"
            disabled={tab.loading}
            onClick={openPdfViewer}
          >
            <FileText size={15} />
            {tab.supported ? '用 PDF 阅读器接管当前页' : '打开 PDF 双语阅读器'}
          </Button>
          <p className="mt-2 text-[10.5px] leading-4 text-slate-400">
            当前标签页是在线 PDF 时自动通过 Background 加载；也可在阅读器中拖入本地 PDF 或粘贴地址。
          </p>
        </section>

        {tab.hostname && isYouTubeHost(tab.hostname) && tab.tabId !== null ? (
          <YoutubeDownloadCard tabId={tab.tabId} />
        ) : null}

        {tab.supported ? <MangaModeCard /> : null}

        <section className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-[12.5px] font-semibold text-slate-800">显示模式</h2>
            <span className="text-[10.5px] text-slate-400">外观与样式在完整设置中调整</span>
          </div>
          <DisplayModePicker
            value={settings.displayMode}
            disabled={busy}
            onChange={(displayMode) => {
              void update({ displayMode });
            }}
          />
        </section>

        {status === 'error' && error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-[11.5px] leading-5 text-red-600"
          >
            <CircleAlert size={14} className="mt-0.5 shrink-0" />
            <span>{getErrorMessage(error)}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-between px-0.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void browser.runtime.openOptionsPage();
            }}
          >
            <Settings2 size={14} />
            完整设置
          </Button>
          <span
            className="text-[10.5px] text-slate-400"
            title="网页双语、PDF 阅读器与 YouTube 双语字幕/下载均已支持"
          >
            v{version} · 网页 · PDF · 字幕 · 图片
          </span>
        </div>
      </main>
    </div>
  );
}
