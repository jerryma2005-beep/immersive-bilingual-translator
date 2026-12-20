import { decodeXmlText } from '@/src/core/engines/DeepSeekProtocol';
import { isRecord } from '@/src/types/messages';
import type { SubtitleRawCue, SubtitleTrackKind } from '@/src/types/youtube';
import { isYouTubeHost } from './url';

/** 字幕文本统一成单行、折叠空白；仅用于 XML 内容时先剥掉标签。 */
export function normalizeCueText(raw: string): string {
  return raw
    .replace(/\r/g, '')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(raw: string): string {
  return raw.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, '');
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseJsonCues(text: string): SubtitleRawCue[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.events)) return [];
  const cues: SubtitleRawCue[] = [];
  for (const event of parsed.events) {
    if (!isRecord(event)) continue;
    if (!Array.isArray(event.segs)) continue;
    const rawText = event.segs
      .map((seg) => (isRecord(seg) && typeof seg.utf8 === 'string' ? seg.utf8 : ''))
      .join('');
    const cueText = normalizeCueText(rawText);
    const start = toNumber(event.tStartMs);
    if (start === null || start < 0) continue;
    const duration = toNumber(event.dDurationMs);
    if (event.aAppend === 1 || event.aAppend === true) {
      const previous = cues.at(-1);
      if (previous && cueText) {
        previous.text = normalizeCueText(`${previous.text} ${cueText}`);
        const end = start + Math.max(0, duration ?? 0);
        previous.durationMs = Math.max(previous.durationMs, Math.round(end - previous.startMs));
      }
      continue;
    }
    if (!cueText) continue;
    cues.push({
      startMs: Math.round(start),
      durationMs: duration !== null && duration > 0 ? Math.round(duration) : 0,
      text: cueText,
    });
  }
  return finalizeDurations(cues);
}

function readAttr(attrs: string, name: string): string | null {
  const match = new RegExp(`\\b${name}\\s*=\\s*["']([^"']*)["']`, 'i').exec(attrs);
  return match?.[1] ?? null;
}

function parseXmlCues(text: string): SubtitleRawCue[] {
  const cues: SubtitleRawCue[] = [];
  const tagPattern = /<(text|p)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(text))) {
    const tag = (match[1] ?? '').toLowerCase();
    const attrs = match[2] ?? '';
    const body = stripTags(match[3] ?? '');
    const cueText = normalizeCueText(decodeXmlText(body));
    if (!cueText) continue;
    let startMs: number | null;
    let durationMs: number | null;
    if (tag === 'p') {
      // srv3：<p t="毫秒" d="毫秒">
      startMs = toNumber(readAttr(attrs, 't'));
      durationMs = toNumber(readAttr(attrs, 'd'));
    } else {
      // srv1：<text start="秒" dur="秒">
      const start = toNumber(readAttr(attrs, 'start'));
      const dur = toNumber(readAttr(attrs, 'dur'));
      startMs = start === null ? null : Math.round(start * 1000);
      durationMs = dur === null ? null : Math.round(dur * 1000);
    }
    if (startMs === null || startMs < 0) continue;
    cues.push({
      startMs,
      durationMs: durationMs !== null && durationMs > 0 ? durationMs : 0,
      text: cueText,
    });
  }
  return finalizeDurations(cues);
}

function parseVttTime(value: string): number | null {
  const match = /^(?:(\d{1,3}):)?(\d{2}):(\d{2})\.(\d{1,3})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  const millis = Number((match[4] ?? '0').padEnd(3, '0'));
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

function parseVttCues(text: string): SubtitleRawCue[] {
  const cues: SubtitleRawCue[] = [];
  const blocks = text.replace(/\r\n?/g, '\n').split(/\n{2,}/);
  for (const block of blocks) {
    const lines = block.split('\n');
    const timingIndex = lines.findIndex((line) => line.includes('-->'));
    if (timingIndex < 0) continue;
    const timing = lines[timingIndex] ?? '';
    const [startRaw, endRaw] = timing.split('-->');
    const startMs = parseVttTime(startRaw?.trim() ?? '');
    const endMs = parseVttTime((endRaw ?? '').trim().split(/\s+/)[0] ?? '');
    if (startMs === null || endMs === null || endMs <= startMs) continue;
    const cueText = normalizeCueText(decodeXmlText(stripTags(lines.slice(timingIndex + 1).join(' '))));
    if (!cueText) continue;
    cues.push({ startMs, durationMs: endMs - startMs, text: cueText });
  }
  return finalizeDurations(cues);
}

function finalizeDurations(input: SubtitleRawCue[]): SubtitleRawCue[] {
  const cues = [...input].sort((a, b) => a.startMs - b.startMs);
  for (let index = 0; index < cues.length; index += 1) {
    const cue = cues[index];
    if (!cue) continue;
    if (cue.durationMs > 0) continue;
    const next = cues[index + 1];
    const fallback = next ? next.startMs - cue.startMs : 2000;
    cue.durationMs = Math.max(1, fallback > 0 ? fallback : 2000);
  }
  return cues;
}

/** 解析 YouTube timedtext：优先 json3，同时兼容 srv3/srv1 XML 与 WebVTT 兜底。 */
export function parseTimedtext(raw: string): SubtitleRawCue[] {
  const text = raw.replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  if (text.startsWith('{') || text.startsWith('[')) {
    const cues = parseJsonCues(text);
    if (cues.length > 0) return cues;
  }
  if (/^\s*<(\?xml|timedtext|transcript)/i.test(text)) {
    const cues = parseXmlCues(text);
    if (cues.length > 0) return cues;
  }
  if (text.startsWith('WEBVTT') || text.includes('-->')) return parseVttCues(text);
  return [];
}

export interface TimedtextQuery {
  videoId: string;
  languageCode: string;
  kind: SubtitleTrackKind;
}

/** 从拦截到的 /api/timedtext 请求地址中读取视频、语言与人工/ASR 类型。 */
export function parseTimedtextQuery(url: string, base?: string): TimedtextQuery | null {
  let parsed: URL;
  try {
    parsed = base ? new URL(url, base) : new URL(url);
  } catch {
    return null;
  }
  if (!parsed.pathname.endsWith('/api/timedtext')) return null;
  if (!isYouTubeHost(parsed.hostname)) return null;
  const params = parsed.searchParams;
  const videoId = params.get('v') ?? '';
  const languageCode = params.get('lang') ?? '';
  if (!videoId || !languageCode) return null;
  return {
    videoId,
    languageCode,
    kind: params.get('kind') === 'asr' ? 'asr' : 'manual',
  };
}
