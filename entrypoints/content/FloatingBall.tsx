import { useCallback, useEffect, useRef, useState } from 'react';
import { CircleAlert, Languages, LoaderCircle, RefreshCw } from 'lucide-react';
import type { TranslationController } from '@/src/core/dom/TranslationController';
import type { TranslationProgress } from '@/src/core/dom/controller-types';
import type { EngineId } from '@/src/types';
import {
  subscribePublicSettings,
  usePublicSettingsStore,
} from '@/src/store/public-settings';
import { usePageSessionStore } from '@/src/store/page-session';
import { cn } from '@/src/utils/cn';
import { isHostAllowed, setHostEnabled } from '@/src/utils/site';
import { ControlPanel } from './components/ControlPanel';
import { useDraggableFab } from './hooks/useDraggableFab';

const TOAST_DURATION_MS = 3200;

interface FloatingBallProps {
  controller: TranslationController;
  onTranslateImages?: () => number;
}

export function FloatingBall({ controller, onTranslateImages }: FloatingBallProps) {
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [progress, setProgress] = useState<TranslationProgress>(() => controller.snapshot());
  const toastTimer = useRef<number | null>(null);
  const settings = usePublicSettingsStore((state) => state.settings);
  const status = usePublicSettingsStore((state) => state.status);
  const error = usePublicSettingsStore((state) => state.error);
  const hydrate = usePublicSettingsStore((state) => state.hydrate);
  const update = usePublicSettingsStore((state) => state.update);
  const { ballStyle, panelStyle, dragging, consumeClick, dragHandlers } = useDraggableFab();
  const translationOn = usePageSessionStore((state) => state.enabled);
  const paused = usePageSessionStore((state) => state.paused);
  const forceFullPage = usePageSessionStore((state) => state.forceFullPage);
  const setEnabled = usePageSessionStore((state) => state.setEnabled);
  const setPaused = usePageSessionStore((state) => state.setPaused);
  const setForceFullPage = usePageSessionStore((state) => state.setForceFullPage);
  const toggleForceFullPage = usePageSessionStore((state) => state.toggleForceFullPage);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, TOAST_DURATION_MS);
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  useEffect(() => {
    void hydrate();
    return subscribePublicSettings();
  }, [hydrate]);

  useEffect(() => controller.subscribe(setProgress), [controller]);

  const hostname = window.location.hostname || '当前页面';
  const siteAllowed = settings ? isHostAllowed(settings.siteRules, hostname) : true;
  const previousAllowed = useRef<boolean | null>(null);

  // 网站规则改变时同步开关状态；本页的手动切换不会被其他设置变更覆盖。
  useEffect(() => {
    if (previousAllowed.current === siteAllowed) return;
    previousAllowed.current = siteAllowed;
    setEnabled(siteAllowed);
    if (!siteAllowed) {
      setPaused(false);
      setForceFullPage(false);
    }
  }, [setEnabled, setForceFullPage, setPaused, siteAllowed]);

  const previousFullPage = useRef(forceFullPage);
  useEffect(() => {
    if (previousFullPage.current === forceFullPage) return;
    previousFullPage.current = forceFullPage;
    if (!siteAllowed) return;
    const shortcut = settings?.shortcuts.translateFullPage ?? 'Alt+W';
    notify(
      forceFullPage
        ? `已开启整页强制翻译 · 再按 ${shortcut} 恢复视口懒加载`
        : '已恢复视口懒加载',
    );
  }, [forceFullPage, notify, settings?.shortcuts.translateFullPage, siteAllowed]);

  const busy = status === 'saving';
  const engine = settings?.translation.engine ?? 'google';
  const mangaMode = settings?.image.mangaMode ?? false;

  useEffect(() => {
    if (settings) controller.updateSettings(settings);
  }, [controller, settings]);

  useEffect(() => {
    controller.setFullPage(forceFullPage);
  }, [controller, forceFullPage]);

  const settingsReady = settings !== null;
  useEffect(() => {
    controller.setActive(settingsReady && siteAllowed && translationOn);
    controller.setPaused(paused);
  }, [controller, settingsReady, siteAllowed, translationOn, paused]);

  const handleEngineChange = (next: EngineId) => {
    if (next === engine) return;
    void update({ translation: { engine: next } }).then((ok) => {
      if (!ok) notify('切换翻译引擎失败，请稍后重试');
    });
  };

  const handleMangaModeChange = (next: boolean) => {
    void update({ image: { mangaMode: next } }).then((ok) => {
      if (!ok) notify('漫画模式设置保存失败');
      else notify(next ? '漫画模式已开启 · 自动翻译页面中的大尺寸图片' : '漫画模式已关闭');
    });
  };

  const handleTranslationChange = (next: boolean) => {
    if (!next) {
      setPaused(false);
      setEnabled(false);
      return;
    }
    if (!siteAllowed && settings) {
      // 默认白名单为空：首次在某个网站打开双语翻译时，把当前 hostname 加入允许列表。
      void update({
        siteRules: setHostEnabled(settings.siteRules, hostname, true),
      }).then((ok) => {
        if (!ok) notify('启用当前网站翻译失败，请稍后重试');
      });
    }
    setPaused(false);
    setEnabled(true);
  };

  const loading = progress.loading > 0;
  const dotClass = !siteAllowed
    ? 'bg-slate-300'
    : paused
      ? 'bg-amber-400'
      : progress.error
        ? 'bg-red-400'
        : translationOn
          ? loading
            ? 'bg-sky-400 animate-pulse'
            : 'bg-emerald-400'
        : 'bg-slate-300';

  return (
    <>
      <button
        type="button"
        aria-label={open ? '收起沉浸式翻译控制面板' : '打开沉浸式翻译控制面板'}
        aria-expanded={open}
        style={ballStyle}
        onClick={(event) => {
          if (consumeClick(event)) return;
          setOpen((value) => !value);
        }}
        {...dragHandlers}
        className={cn(
          'my-immersive-font pointer-events-auto fixed z-[2147483647] flex h-12 w-12 touch-none select-none items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-violet-500 to-teal-400 text-white shadow-float ring-2 ring-white/70 transition-[transform,box-shadow,ring] duration-200 hover:scale-105 hover:shadow-[0_16px_40px_-8px_rgba(79,70,229,0.55)] active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-indigo-300',
          dragging ? 'scale-105 cursor-grabbing' : 'cursor-grab',
          open && 'scale-105 ring-4 ring-indigo-300/70',
        )}
      >
        <Languages size={21} strokeWidth={2.2} />
        <span
          aria-hidden="true"
          className={cn(
            'absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white transition-colors',
            dotClass,
          )}
        />
      </button>

      {open && settings ? (
        <ControlPanel
          hostname={hostname}
          siteAllowed={siteAllowed}
          translationOn={translationOn}
          paused={paused}
          fullPage={forceFullPage}
          engine={engine}
          mangaMode={mangaMode}
          busy={busy}
          progress={progress}
          error={status === 'error' ? error : progress.error}
          panelStyle={panelStyle}
          onClose={() => setOpen(false)}
          onTranslationChange={handleTranslationChange}
          onTogglePause={() => setPaused(!paused)}
          onToggleFullPage={toggleForceFullPage}
          onEngineChange={handleEngineChange}
          onMangaModeChange={handleMangaModeChange}
          onTranslateImages={() => {
            const count = onTranslateImages?.() ?? 0;
            notify(count > 0 ? `已加入 ${count} 张图片的翻译队列` : '未找到可翻译的大图');
          }}
        />
      ) : null}

      {open && !settings ? (
        <div
          role="dialog"
          aria-label="沉浸式翻译控制面板正在读取配置"
          style={panelStyle}
          className="my-immersive-font pointer-events-auto fixed z-[2147483647] flex w-[318px] items-center gap-3 rounded-2xl border border-white/70 bg-white/95 p-4 text-slate-700 shadow-float backdrop-blur-xl"
        >
          {status === 'error' ? (
            <>
              <CircleAlert size={18} className="shrink-0 text-red-500" />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-medium text-slate-800">读取配置失败</div>
                <div className="mt-0.5 line-clamp-2 text-[10.5px] leading-4 text-slate-400">
                  {error ?? '请稍后重试'}
                </div>
              </div>
              <button
                type="button"
                aria-label="重新读取配置"
                onClick={() => {
                  void hydrate();
                }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-indigo-600 hover:bg-indigo-50"
              >
                <RefreshCw size={14} />
              </button>
            </>
          ) : (
            <>
              <LoaderCircle size={17} className="animate-spin text-indigo-500" />
              <span className="text-[12px] text-slate-500">正在读取本机配置…</span>
            </>
          )}
        </div>
      ) : null}

      {toast ? (
        <div
          role="status"
          className="my-immersive-font pointer-events-none fixed bottom-5 right-[72px] z-[2147483647] max-w-[250px] rounded-xl bg-slate-900/95 px-3 py-2 text-[11px] leading-4 text-white shadow-float"
        >
          {toast}
        </div>
      ) : null}
    </>
  );
}
