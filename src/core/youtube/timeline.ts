import type {
  SubtitleDisplayCue,
  SubtitleRawCue,
} from '@/src/types/youtube';
import { visibleCharCount, type SubtitleSentence } from './segmenter';

const TRAILING_PUNCTUATION = /[，。！？；：、,.!?;:)\]}）》」』】"”’]/;
const ASCII_WORD_CHAR = /[A-Za-z0-9]/;
const COMBINING_MARK = /\p{M}/u;

function isWordBoundary(chars: readonly string[], position: number): boolean {
  if (position <= 0 || position >= chars.length) return true;
  const before = chars[position - 1] ?? '';
  const after = chars[position] ?? '';
  return !(ASCII_WORD_CHAR.test(before) && ASCII_WORD_CHAR.test(after));
}

function adjustBoundary(chars: readonly string[], rawEnd: number, start: number): number {
  let end = Math.max(start, Math.min(chars.length, rawEnd));
  while (end < chars.length && COMBINING_MARK.test(chars[end] ?? '')) end += 1;
  while (end < chars.length && TRAILING_PUNCTUATION.test(chars[end] ?? '')) end += 1;
  if (end <= start || end >= chars.length || isWordBoundary(chars, end)) return end;
  // 不把拉丁单词从中间切开：先在附近向后找空白，再向前找边界，最多偏移 12 个字符。
  const limit = Math.min(chars.length, end + 12);
  for (let cursor = end + 1; cursor <= limit; cursor += 1) {
    if (isWordBoundary(chars, cursor)) return cursor;
  }
  for (let cursor = end - 1; cursor > start && cursor >= end - 12; cursor -= 1) {
    if (isWordBoundary(chars, cursor)) return cursor;
  }
  return end;
}

/**
 * 把整句译文按各原始碎片的源文字符权重拆分回碎片时间轴。
 * 纯按比例切分，并对拉丁单词边界、组合符与尾随标点做小幅修正。
 */
export function splitByCharRatio(
  translation: string,
  weights: readonly number[],
): string[] {
  const count = weights.length;
  if (count === 0) return [];
  const text = translation.replace(/\s+/g, ' ').trim();
  if (count === 1) return [text];
  const chars = Array.from(text);
  if (chars.length === 0) return new Array<string>(count).fill('');
  const safeWeights = weights.map((weight) => Math.max(1, Math.round(weight) || 1));
  const total = safeWeights.reduce((sum, weight) => sum + weight, 0);
  const parts: string[] = [];
  let start = 0;
  let cumulative = 0;
  for (let index = 0; index < count - 1; index += 1) {
    cumulative += safeWeights[index] ?? 1;
    const ideal = Math.round((chars.length * cumulative) / total);
    const end = adjustBoundary(chars, Math.max(start, ideal), start);
    parts.push(chars.slice(start, end).join('').trim());
    start = end;
  }
  parts.push(chars.slice(start).join('').trim());
  return parts;
}

/**
 * 根据（可能只完成一部分的）整句译文重建渲染/导出时间轴。
 * sentenceTranslations[i] 为空时该句覆盖的碎片译文片段保持空字符串。
 */
export function buildDisplayCues(
  cues: readonly SubtitleRawCue[],
  sentences: readonly SubtitleSentence[],
  sentenceTranslations: readonly (string | undefined)[],
): SubtitleDisplayCue[] {
  const display: SubtitleDisplayCue[] = cues.map((cue) => ({
    startMs: cue.startMs,
    durationMs: cue.durationMs,
    text: cue.text,
    translation: '',
  }));
  for (const sentence of sentences) {
    const translation = sentenceTranslations[sentence.index];
    if (!translation || !translation.trim()) continue;
    const weights: number[] = [];
    for (let cueIndex = sentence.cueStart; cueIndex <= sentence.cueEnd; cueIndex += 1) {
      weights.push(visibleCharCount(cues[cueIndex]?.text ?? ''));
    }
    const parts = splitByCharRatio(translation, weights);
    parts.forEach((part, offset) => {
      const target = display[sentence.cueStart + offset];
      if (target) target.translation = part;
    });
  }
  return display;
}

/** 返回 timeMs 时刻正在显示的原始碎片（重叠时采用最晚开始且仍覆盖当前时刻的碎片）。 */
export function findActiveCue(
  cues: readonly SubtitleDisplayCue[],
  timeMs: number,
): SubtitleDisplayCue | null {
  let low = 0;
  let high = cues.length - 1;
  let candidate = -1;
  while (low <= high) {
    const middle = (low + high) >> 1;
    const cue = cues[middle];
    if (!cue) break;
    if (cue.startMs <= timeMs) {
      candidate = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  for (let index = candidate; index >= 0; index -= 1) {
    const cue = cues[index];
    if (!cue) continue;
    if (cue.startMs + cue.durationMs > timeMs) return cue;
  }
  return null;
}

/** 同一语言无需调用翻译接口时，直接把原文作为译文（保持逐条精确时间）。 */
export function buildSameLanguageDisplay(
  cues: readonly SubtitleRawCue[],
): SubtitleDisplayCue[] {
  return cues.map((cue) => ({ ...cue, translation: cue.text }));
}
