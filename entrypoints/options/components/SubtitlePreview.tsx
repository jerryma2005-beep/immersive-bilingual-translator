import type { YoutubeSettings } from '@/src/types';

interface SubtitlePreviewProps {
  settings: YoutubeSettings;
}

/** Options 中的双语字幕实时预览，与播放器内字幕层使用同一组样式字段。 */
export function SubtitlePreview({ settings }: SubtitlePreviewProps) {
  const lines = [
    { key: 'original', text: 'This is the original subtitle line.', color: settings.originalColor },
    { key: 'translation', text: '这是译文主字幕示例。', color: settings.translationColor },
  ];
  const ordered = settings.subtitleOrder === 'translation-first' ? [...lines].reverse() : lines;
  return (
    <div
      data-options-subtitle-preview=""
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card"
    >
      <div className="border-b border-slate-100 px-4 py-3">
        <div className="text-[12.5px] font-semibold text-slate-800">字幕效果预览</div>
        <div className="mt-0.5 text-[10.5px] text-slate-400">
          与播放器字幕层共用字号、颜色、遮罩与位置
        </div>
      </div>
      <div className="relative h-[250px] overflow-hidden bg-[radial-gradient(circle_at_30%_20%,#334155,#0f172a_65%)] text-white">
        <div className="absolute left-4 top-4 flex items-center gap-1.5 text-[10px] text-white/45">
          <span className="flex h-6 w-6 items-center justify-center rounded-full border border-white/30">
            ▶
          </span>
          视频预览
        </div>
        <div
          className="absolute left-1/2 w-[88%] max-w-[300px] -translate-x-1/2 rounded-lg px-3 py-1.5 text-center"
          style={{
            bottom: `${settings.offsetPercent}%`,
            background: `rgba(0, 0, 0, ${settings.backgroundOpacity})`,
            fontSize: `${Math.max(12, Math.round(settings.fontSize * 0.82))}px`,
            lineHeight: 1.35,
            textShadow: '0 1px 2px rgba(0,0,0,.9)',
          }}
        >
          {ordered.map((line) => (
            <div key={line.key} className="break-words" style={{ color: line.color }}>
              {line.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
