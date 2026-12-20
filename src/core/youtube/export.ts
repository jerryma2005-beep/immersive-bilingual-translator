import type {
  SubtitleDisplayCue,
  SubtitleExportContent,
  SubtitleExportInput,
  SubtitleExportOptions,
  SubtitleExportOutput,
  SubtitleExportStyle,
} from '@/src/types/youtube';
import { buildSubtitleFilename } from './filename';

const MIME_TYPES: Record<SubtitleExportOptions['format'], string> = {
  srt: 'application/x-subrip;charset=utf-8',
  vtt: 'text/vtt;charset=utf-8',
  ass: 'text/x-ssa;charset=utf-8',
  txt: 'text/plain;charset=utf-8',
};

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function cleanLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function formatSrtTime(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  const millis = total % 1000;
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(millis, 3)}`;
}

function formatVttTime(ms: number): string {
  return formatSrtTime(ms).replace(',', '.');
}

function formatAssTime(ms: number): string {
  const centis = Math.max(0, Math.round(ms / 10));
  const hours = Math.floor(centis / 360_000);
  const minutes = Math.floor((centis % 360_000) / 6000);
  const seconds = Math.floor((centis % 6000) / 100);
  const fraction = centis % 100;
  return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(fraction)}`;
}

function plainClock(ms: number): string {
  const total = Math.max(0, Math.round(ms));
  const hours = Math.floor(total / 3_600_000);
  const minutes = Math.floor((total % 3_600_000) / 60_000);
  const seconds = Math.floor((total % 60_000) / 1000);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function escapeVtt(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAss(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}');
}

function linesFor(
  cue: SubtitleDisplayCue,
  content: SubtitleExportContent,
  order: SubtitleExportOptions['order'],
): { original: string; translation: string } {
  const original = cleanLine(cue.text);
  const translation = cleanLine(cue.translation);
  if (content === 'original') return { original, translation: '' };
  if (content === 'translation') return { original: '', translation };
  if (order === 'translation-first') return { original, translation };
  return { original, translation };
}

function orderedLines(
  cue: SubtitleDisplayCue,
  content: SubtitleExportContent,
  order: SubtitleExportOptions['order'],
): string[] {
  const { original, translation } = linesFor(cue, content, order);
  const lines = order === 'translation-first' ? [translation, original] : [original, translation];
  return lines.filter((line) => line.length > 0);
}

function buildSrt(
  cues: readonly SubtitleDisplayCue[],
  options: SubtitleExportOptions,
): string {
  const blocks: string[] = [];
  let sequence = 0;
  for (const cue of cues) {
    const lines = orderedLines(cue, options.content, options.order);
    if (lines.length === 0) continue;
    sequence += 1;
    const start = formatSrtTime(cue.startMs);
    const end = formatSrtTime(cue.startMs + Math.max(1, cue.durationMs));
    blocks.push(`${sequence}\n${start} --> ${end}\n${lines.join('\n')}`);
  }
  return blocks.length > 0 ? `${blocks.join('\n\n')}\n` : '';
}

function buildVtt(
  cues: readonly SubtitleDisplayCue[],
  options: SubtitleExportOptions,
): string {
  const blocks: string[] = ['WEBVTT'];
  for (const cue of cues) {
    const lines = orderedLines(cue, options.content, options.order).map(escapeVtt);
    if (lines.length === 0) continue;
    const start = formatVttTime(cue.startMs);
    const end = formatVttTime(cue.startMs + Math.max(1, cue.durationMs));
    blocks.push(`${start} --> ${end}\n${lines.join('\n')}`);
  }
  return `${blocks.join('\n\n')}\n`;
}

function hexToBgr(hex: string): string {
  const match = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!match) return 'FFFFFF';
  return `${match[3] ?? 'FF'}${match[2] ?? 'FF'}${match[1] ?? 'FF'}`.toUpperCase();
}

function assInlineColor(hex: string): string {
  return `\\c&H${hexToBgr(hex)}&`;
}

function assStyleColor(hex: string): string {
  return `&H00${hexToBgr(hex)}`;
}

function resolveStyle(style: SubtitleExportStyle | undefined): SubtitleExportStyle {
  return {
    originalColor: style?.originalColor ?? '#ffffff',
    translationColor: style?.translationColor ?? '#fde68a',
    fontSize: style?.fontSize ?? 20,
  };
}

function buildAss(
  cues: readonly SubtitleDisplayCue[],
  options: SubtitleExportOptions,
): string {
  const style = resolveStyle(options.style);
  const fontSize = Math.max(24, Math.round(style.fontSize * 2.8));
  const firstColor =
    options.content === 'translation'
      ? style.translationColor
      : options.content === 'original'
        ? style.originalColor
        : options.order === 'translation-first'
          ? style.translationColor
          : style.originalColor;
  const lines = [
    '[Script Info]',
    '; Generated by 沉浸式双语翻译',
    'ScriptType: v4.00+',
    'PlayResX: 1920',
    'PlayResY: 1080',
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Noto Sans SC,${fontSize},${assStyleColor(firstColor)},&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,3,1,2,80,80,90,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];
  for (const cue of cues) {
    const { original, translation } = linesFor(cue, options.content, options.order);
    let text = '';
    if (options.content === 'bilingual') {
      const first = options.order === 'translation-first' ? translation : original;
      const second = options.order === 'translation-first' ? original : translation;
      const secondColor =
        options.order === 'translation-first' ? style.originalColor : style.translationColor;
      if (first && second) {
        text = `${escapeAss(first)}\\N{${assInlineColor(secondColor)}}${escapeAss(second)}{\\r}`;
      } else {
        text = escapeAss(first || second);
      }
    } else {
      text = escapeAss(options.content === 'original' ? original : translation);
    }
    if (!text.trim()) continue;
    const start = formatAssTime(cue.startMs);
    const end = formatAssTime(cue.startMs + Math.max(1, cue.durationMs));
    lines.push(`Dialogue: 0,${start},${end},Default,,0,0,0,,${text}`);
  }
  return `${lines.join('\n')}\n`;
}

function buildTxt(
  cues: readonly SubtitleDisplayCue[],
  options: SubtitleExportOptions,
): string {
  const lines: string[] = [];
  for (const cue of cues) {
    const cueLines = orderedLines(cue, options.content, options.order);
    if (cueLines.length === 0) continue;
    const prefix = options.timestamps ? `[${plainClock(cue.startMs)}] ` : '';
    for (const line of cueLines) lines.push(`${prefix}${line}`);
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

/** 生成字幕导出文件（.srt / .vtt / .ass / .txt）。 */
export function buildSubtitleExport(
  input: SubtitleExportInput,
  options: SubtitleExportOptions,
): SubtitleExportOutput {
  let content = '';
  switch (options.format) {
    case 'srt':
      content = buildSrt(input.cues, options);
      break;
    case 'vtt':
      content = buildVtt(input.cues, options);
      break;
    case 'ass':
      content = buildAss(input.cues, options);
      break;
    case 'txt':
      content = buildTxt(input.cues, options);
      break;
  }
  return {
    content,
    filename: buildSubtitleFilename(input, options),
    mimeType: MIME_TYPES[options.format],
  };
}
