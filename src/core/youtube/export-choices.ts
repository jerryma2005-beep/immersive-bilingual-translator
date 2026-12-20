import type {
  SubtitleExportContent,
  SubtitleExportFormat,
  SubtitleOrder,
  YoutubeSubtitleSnapshot,
} from '@/src/types/youtube';

export type SubtitleExportChoice =
  | 'bilingual-original'
  | 'bilingual-translation'
  | 'translation'
  | 'original';

export interface SubtitleExportSelection {
  format: SubtitleExportFormat;
  content: SubtitleExportContent;
  order: SubtitleOrder;
  timestamps: boolean;
}

export const SUBTITLE_FORMAT_OPTIONS: readonly { value: SubtitleExportFormat; label: string }[] = [
  { value: 'srt', label: 'SRT (.srt)' },
  { value: 'vtt', label: 'WebVTT (.vtt)' },
  { value: 'ass', label: 'ASS (.ass)' },
  { value: 'txt', label: '纯文本 (.txt)' },
];

export const SUBTITLE_EXPORT_CHOICE_OPTIONS: readonly {
  value: SubtitleExportChoice;
  label: string;
}[] = [
  { value: 'bilingual-original', label: '双语 · 原上译下' },
  { value: 'bilingual-translation', label: '双语 · 译上原下' },
  { value: 'translation', label: '仅译文' },
  { value: 'original', label: '仅原文' },
];

export function selectionFromChoice(
  choice: SubtitleExportChoice,
  format: SubtitleExportFormat,
  timestamps: boolean,
): SubtitleExportSelection {
  switch (choice) {
    case 'bilingual-translation':
      return { format, content: 'bilingual', order: 'translation-first', timestamps };
    case 'translation':
      return { format, content: 'translation', order: 'original-first', timestamps };
    case 'original':
      return { format, content: 'original', order: 'original-first', timestamps };
    default:
      return { format, content: 'bilingual', order: 'original-first', timestamps };
  }
}

export function isSubtitleTranslationReady(snapshot: YoutubeSubtitleSnapshot | null): boolean {
  return Boolean(
    snapshot &&
      snapshot.status === 'translated' &&
      snapshot.sentenceCount > 0 &&
      snapshot.translatedCount === snapshot.sentenceCount,
  );
}

export function canDownloadSelection(
  snapshot: YoutubeSubtitleSnapshot | null,
  choice: SubtitleExportChoice,
): boolean {
  if (!snapshot || snapshot.cues.length === 0) return false;
  return choice === 'original' || isSubtitleTranslationReady(snapshot);
}
