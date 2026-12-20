/** 字幕主副行顺序：原文在上或译文在上。 */
export type SubtitleOrder = 'original-first' | 'translation-first';

/** 人工上传字幕 / YouTube 自动生成 ASR 字幕。 */
export type SubtitleTrackKind = 'manual' | 'asr';

export type SubtitleExportFormat = 'srt' | 'vtt' | 'ass' | 'txt';

/** 导出内容组合：双语、仅译文、仅原文。 */
export type SubtitleExportContent = 'bilingual' | 'translation' | 'original';

/** 下发给 UI / Popup 的轨道摘要，不包含带签名的 baseUrl。 */
export interface SubtitleTrackSummary {
  id: string;
  languageCode: string;
  name: string;
  kind: SubtitleTrackKind;
}

/** MAIN world → Content Script 的轨道信息，包含 timedtext baseUrl（仅留在页面与后台代理之间）。 */
export interface SubtitleRawTrack extends SubtitleTrackSummary {
  baseUrl: string;
}

/** timedtext 解析后的原始字幕碎片，对应 YouTube 的 tStartMs / dDurationMs。 */
export interface SubtitleRawCue {
  startMs: number;
  durationMs: number;
  text: string;
}

/** 渲染与导出共用的时间轴条目：原始时间 + 按字符比例回填的译文片段。 */
export interface SubtitleDisplayCue extends SubtitleRawCue {
  translation: string;
}

export type YoutubeSubtitleStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'translating'
  | 'translated'
  | 'error';

/** Content Script 提供给 Popup 的只读字幕快照。 */
export interface YoutubeSubtitleSnapshot {
  videoId: string;
  title: string;
  enabled: boolean;
  status: YoutubeSubtitleStatus;
  error: string | null;
  tracks: SubtitleTrackSummary[];
  selectedTrackId: string | null;
  languageCode: string | null;
  trackKind: SubtitleTrackKind | null;
  cues: SubtitleDisplayCue[];
  sentenceCount: number;
  translatedCount: number;
}

export interface SubtitleExportStyle {
  originalColor: string;
  translationColor: string;
  fontSize: number;
}

export interface SubtitleExportOptions {
  format: SubtitleExportFormat;
  content: SubtitleExportContent;
  order: SubtitleOrder;
  /** 仅 .txt 生效：是否在每句前附加 [HH:MM:SS] 时间戳。 */
  timestamps: boolean;
  /** ASS 使用；颜色需为 #RRGGBB。 */
  style: SubtitleExportStyle;
}

export interface SubtitleExportInput {
  title: string;
  /** 译文/双语文件名使用；仅原文时改用 sourceLanguageCode。 */
  targetLanguageCode: string;
  sourceLanguageCode: string;
  cues: readonly SubtitleDisplayCue[];
}

export interface SubtitleExportOutput {
  content: string;
  filename: string;
  mimeType: string;
}
