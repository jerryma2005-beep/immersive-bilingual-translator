import { useEffect, useRef, useState } from 'react';
import { Captions, CircleAlert, Download, LoaderCircle } from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { Select } from '@/src/components/ui/Inputs';
import { Switch } from '@/src/components/ui/Switch';
import { buildSubtitleExport } from '@/src/core/youtube/export';
import {
  SUBTITLE_EXPORT_CHOICE_OPTIONS,
  SUBTITLE_FORMAT_OPTIONS,
  canDownloadSelection,
  selectionFromChoice,
  type SubtitleExportChoice,
} from '@/src/core/youtube/export-choices';
import { describeYoutubeStatus } from '@/src/core/youtube/status';
import { usePublicSettingsStore } from '@/src/store/public-settings';
import type {
  SubtitleExportFormat,
  YoutubeSubtitleSnapshot,
} from '@/src/types/youtube';
import { getErrorMessage } from '@/src/utils/errors';
import { downloadTextFile } from '@/src/utils/download';
import { sendTabMessage } from '@/src/utils/messaging';

interface YoutubeDownloadCardProps {
  tabId: number;
}

/** Popup 中的 YouTube 字幕卡片：读取当前标签页快照，支持开关、查看进度与导出下载。 */
export function YoutubeDownloadCard({ tabId }: YoutubeDownloadCardProps) {
  const settings = usePublicSettingsStore((state) => state.settings);
  const update = usePublicSettingsStore((state) => state.update);
  const saving = usePublicSettingsStore((state) => state.status === 'saving');
  const [snapshot, setSnapshot] = useState<YoutubeSubtitleSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [format, setFormat] = useState<SubtitleExportFormat>('srt');
  const [choice, setChoice] = useState<SubtitleExportChoice>('bilingual-original');
  const [timestamps, setTimestamps] = useState(false);
  const choiceInitialized = useRef(false);

  useEffect(() => {
    if (!settings || choiceInitialized.current) return;
    choiceInitialized.current = true;
    setChoice(
      settings.youtube.subtitleOrder === 'translation-first'
        ? 'bilingual-translation'
        : 'bilingual-original',
    );
  }, [settings]);

  useEffect(() => {
    let cancelled = false;
    let timer: number | null = null;
    setLoaded(false);
    setSnapshot(null);
    const poll = async () => {
      try {
        const next = await sendTabMessage(tabId, 'youtube/get-snapshot', null);
        if (cancelled) return;
        setSnapshot(next);
        setError(null);
        setLoaded(true);
      } catch (pollError) {
        if (cancelled) return;
        setError(getErrorMessage(pollError));
        setLoaded(true);
      }
    };
    void poll();
    timer = window.setInterval(() => {
      void poll();
    }, 1000);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
    };
  }, [tabId]);

  if (!settings) return null;

  const statusText = describeYoutubeStatus(snapshot);
  const canDownload = canDownloadSelection(snapshot, choice);
  const hasCues = Boolean(snapshot && snapshot.cues.length > 0);
  const canToggle = Boolean(snapshot && snapshot.videoId) && !saving;

  const handleToggle = (next: boolean) => {
    void update({ youtube: { bilingualSubtitles: next } });
  };

  const handleDownload = () => {
    if (!snapshot || !canDownload) return;
    const selection = selectionFromChoice(choice, format, timestamps);
    const output = buildSubtitleExport(
      {
        title: snapshot.title || 'YouTube视频',
        targetLanguageCode: settings.translation.targetLang,
        sourceLanguageCode: snapshot.languageCode ?? 'und',
        cues: snapshot.cues,
      },
      {
        ...selection,
        style: {
          originalColor: settings.youtube.originalColor,
          translationColor: settings.youtube.translationColor,
          fontSize: settings.youtube.fontSize,
        },
      },
    );
    if (output.content) downloadTextFile(output.filename, output.content, output.mimeType);
  };

  let hint = '';
  if (snapshot && snapshot.videoId) {
    if (!snapshot.enabled) hint = '开启双语字幕并等待加载完成后可下载。';
    else if (!hasCues) hint = '字幕加载完成后可下载。';
    else if (!canDownload && choice !== 'original') hint = '字幕翻译完成后可下载译文或双语文件。';
    else hint = '';
  }

  return (
    <section
      data-popup-youtube-card=""
      className="rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-500">
            <Captions size={15} />
          </span>
          <h2 className="text-[12.5px] font-semibold text-slate-800">YouTube 字幕</h2>
        </div>
        <span className="text-[10.5px] text-slate-400">阶段 5 · 双语字幕</span>
      </div>

      {!loaded ? (
        <p className="mt-3 flex items-center gap-2 text-[11px] text-slate-500">
          <LoaderCircle size={13} className="animate-spin text-indigo-500" />
          正在读取当前视频的字幕状态…
        </p>
      ) : error ? (
        <p
          role="alert"
          data-popup-youtube-error=""
          className="mt-3 flex items-start gap-1.5 rounded-lg border border-red-100 bg-red-50 px-2.5 py-2 text-[10.5px] leading-4 text-red-600"
        >
          <CircleAlert size={12} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : !snapshot || !snapshot.videoId ? (
        <p className="mt-3 text-[11px] leading-5 text-slate-500">
          当前页面不是 YouTube 视频页面；打开 watch 或 shorts 页面后可在此下载字幕。
        </p>
      ) : (
        <>
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
            <span className="min-w-0 truncate text-[10.5px] text-slate-500" title={snapshot.title}>
              {snapshot.title || 'YouTube 视频'}
            </span>
            <Switch
              checked={settings.youtube.bilingualSubtitles}
              disabled={!canToggle}
              ariaLabel="开关 YouTube 双语字幕"
              onCheckedChange={handleToggle}
            />
          </div>

          <p
            data-popup-youtube-status=""
            className={
              snapshot.status === 'error'
                ? 'mt-2 rounded-lg border border-red-100 bg-red-50 px-2.5 py-1.5 text-[10.5px] leading-4 text-red-600'
                : 'mt-2 text-[10.5px] leading-4 text-slate-500'
            }
          >
            {statusText}
          </p>

          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Select
              aria-label="字幕导出格式"
              data-popup-youtube-format=""
              value={format}
              onChange={(event) => setFormat(event.target.value as SubtitleExportFormat)}
            >
              {SUBTITLE_FORMAT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
            <Select
              aria-label="字幕导出内容"
              data-popup-youtube-content=""
              value={choice}
              onChange={(event) => setChoice(event.target.value as SubtitleExportChoice)}
            >
              {SUBTITLE_EXPORT_CHOICE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </Select>
          </div>

          <label className="mt-2 flex items-center gap-1.5 text-[10.5px] text-slate-500">
            <input
              type="checkbox"
              data-popup-youtube-timestamps=""
              checked={timestamps}
              disabled={format !== 'txt'}
              onChange={(event) => setTimestamps(event.target.checked)}
              className="h-3.5 w-3.5 accent-indigo-600"
            />
            TXT 带时间戳 [HH:MM:SS]
          </label>

          <Button
            size="md"
            variant="primary"
            className="mt-2.5 w-full justify-center"
            data-popup-youtube-download=""
            disabled={!canDownload}
            onClick={handleDownload}
          >
            <Download size={14} />
            下载字幕
          </Button>
          {hint ? <p className="mt-1.5 text-[10px] leading-4 text-slate-400">{hint}</p> : null}
          <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
            也可在播放器右下角「译」按钮的菜单中切换字幕轨道与下载。
          </p>
        </>
      )}
    </section>
  );
}
