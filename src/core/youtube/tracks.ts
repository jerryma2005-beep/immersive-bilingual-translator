import { isRecord } from '@/src/types/messages';
import type {
  SubtitleRawTrack,
  SubtitleTrackKind,
  SubtitleTrackSummary,
} from '@/src/types/youtube';

export interface PlayerSnapshot {
  videoId: string;
  title: string;
  tracks: SubtitleRawTrack[];
}

function readRunsName(value: unknown): string {
  if (!isRecord(value)) return '';
  if (typeof value.simpleText === 'string') return value.simpleText.trim();
  if (!Array.isArray(value.runs)) return '';
  return value.runs
    .map((run) => (isRecord(run) && typeof run.text === 'string' ? run.text : ''))
    .join('')
    .trim();
}

function readTrackKind(kind: unknown, vssId: string): SubtitleTrackKind {
  return kind === 'asr' || vssId.startsWith('a.') ? 'asr' : 'manual';
}

/**
 * 从 ytInitialPlayerResponse / movie_player.getPlayerResponse() 中提取轨道摘要。
 * 仅解析纯数据，不访问 DOM；MAIN world 与测试共用。
 */
export function parsePlayerSnapshot(response: unknown): PlayerSnapshot | null {
  if (!isRecord(response)) return null;
  const details = isRecord(response.videoDetails) ? response.videoDetails : null;
  if (!details || typeof details.videoId !== 'string' || !details.videoId) return null;
  const videoId = details.videoId;
  const title = typeof details.title === 'string' ? details.title.trim().slice(0, 300) : '';
  const captions = isRecord(response.captions) ? response.captions : null;
  const renderer =
    captions && isRecord(captions.playerCaptionsTracklistRenderer)
      ? captions.playerCaptionsTracklistRenderer
      : null;
  const rawTracks = renderer && Array.isArray(renderer.captionTracks)
    ? renderer.captionTracks
    : [];
  const tracks: SubtitleRawTrack[] = [];
  const seen = new Set<string>();
  for (const raw of rawTracks) {
    if (!isRecord(raw)) continue;
    if (typeof raw.baseUrl !== 'string' || !raw.baseUrl) continue;
    if (typeof raw.languageCode !== 'string' || !raw.languageCode) continue;
    const vssId = typeof raw.vssId === 'string' ? raw.vssId : '';
    const kind = readTrackKind(raw.kind, vssId);
    const languageCode = raw.languageCode.slice(0, 40);
    const name =
      readRunsName(raw.name) || readRunsName(raw.trackName) || languageCode.slice(0, 80);
    const baseId = vssId || `${kind}:${languageCode}`;
    let id = baseId;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${baseId}#${suffix}`;
      suffix += 1;
    }
    seen.add(id);
    tracks.push({ id, languageCode, name: name.slice(0, 120), kind, baseUrl: raw.baseUrl });
  }
  return { videoId, title, tracks };
}

/** 去掉带签名的 baseUrl，只留可以下发给 Popup / UI 的字段。 */
export function toTrackSummaries(tracks: readonly SubtitleRawTrack[]): SubtitleTrackSummary[] {
  return tracks.map(({ id, languageCode, name, kind }) => ({ id, languageCode, name, kind }));
}

/** 归一化语言基础代码：zh-CN / zh-Hans → zh，iw → he 等。 */
export function normalizeLanguageBase(code: string): string {
  const base = code.trim().toLowerCase().split(/[-_]/)[0] ?? '';
  switch (base) {
    case 'iw':
      return 'he';
    case 'in':
      return 'id';
    case 'jw':
      return 'jv';
    default:
      return base;
  }
}

export interface TrackChoiceOptions {
  sourceLang: string;
  targetLang: string;
}

/**
 * 自动选择字幕轨道：优先用户指定源语言；其次避开目标语言、优先人工字幕，再按 YouTube 返回顺序。
 * 同一语言同时存在人工与自动字幕时自然倾向人工，分段更规整。
 */
export function chooseTrack(
  tracks: readonly SubtitleRawTrack[],
  options: TrackChoiceOptions,
): SubtitleRawTrack | null {
  const target = normalizeLanguageBase(options.targetLang);
  const source =
    options.sourceLang && options.sourceLang.toLowerCase() !== 'auto'
      ? normalizeLanguageBase(options.sourceLang)
      : '';
  let best: SubtitleRawTrack | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let index = 0; index < tracks.length; index += 1) {
    const track = tracks[index];
    if (!track) continue;
    const base = normalizeLanguageBase(track.languageCode);
    let score = -index;
    if (source && base === source) score += 1000;
    if (target) score += base === target ? -200 : 100;
    if (track.kind === 'manual') score += 20;
    if (score > bestScore) {
      best = track;
      bestScore = score;
    }
  }
  return best;
}
