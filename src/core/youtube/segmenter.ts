import type { SubtitleRawCue, SubtitleTrackKind } from '@/src/types/youtube';

/** 语义句：由一段连续的原始字幕碎片组成，用于整句送入翻译引擎。 */
export interface SubtitleSentence {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
  /** 在原始 cues 数组中的闭区间下标，用于把译文按字符比例回填。 */
  cueStart: number;
  cueEnd: number;
}

const CJK_CHAR = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]/;
const SENTENCE_END = /[.!?。！？…]["'”’)\]）】》]*$/;

/** 拼接相邻碎片：中日文之间不加空格，拉丁文字之间保留一个空格。 */
export function joinCueTexts(left: string, right: string): string {
  if (!left) return right;
  if (!right) return left;
  const last = left.slice(-1);
  const first = right.slice(0, 1);
  if (CJK_CHAR.test(last) || CJK_CHAR.test(first)) return `${left}${right}`;
  return `${left} ${right}`;
}

export function visibleCharCount(text: string): number {
  return Array.from(text.replace(/\s+/g, '')).length;
}

/**
 * 智能断句：
 * - ASR 自动字幕按时间间隙（约 1.1s）、句末标点与长度上限（220 字符）合并成语义句；
 * - 人工字幕本身较规整，仅在近距离碎片、无句末标点或超长时合并（600ms / 180 字符）。
 * 只在原始碎片边界切分，保证后续能按字符比例精确映射回每条 tStartMs / dDurationMs。
 */
export function segmentCues(
  cues: readonly SubtitleRawCue[],
  kind: SubtitleTrackKind,
): SubtitleSentence[] {
  const gapLimitMs = kind === 'asr' ? 1100 : 600;
  const maxChars = kind === 'asr' ? 220 : 180;
  const sentences: SubtitleSentence[] = [];
  let buffer: { cue: SubtitleRawCue; cueIndex: number }[] = [];
  let bufferText = '';

  const flush = () => {
    const first = buffer[0];
    const last = buffer[buffer.length - 1];
    if (!first || !last) return;
    const endMs = Math.max(...buffer.map((item) => item.cue.startMs + item.cue.durationMs));
    sentences.push({
      index: sentences.length,
      startMs: first.cue.startMs,
      endMs,
      text: bufferText,
      cueStart: first.cueIndex,
      cueEnd: last.cueIndex,
    });
    buffer = [];
    bufferText = '';
  };

  cues.forEach((cue, cueIndex) => {
    if (!cue.text.trim()) return;
    const previous = buffer[buffer.length - 1];
    if (previous) {
      const gapMs = cue.startMs - (previous.cue.startMs + previous.cue.durationMs);
      const terminal = SENTENCE_END.test(bufferText);
      const prospective = joinCueTexts(bufferText, cue.text);
      if (
        terminal ||
        gapMs > gapLimitMs ||
        visibleCharCount(prospective) > maxChars
      ) {
        flush();
      }
    }
    buffer.push({ cue, cueIndex });
    bufferText = joinCueTexts(bufferText, cue.text);
  });
  flush();
  return sentences;
}
