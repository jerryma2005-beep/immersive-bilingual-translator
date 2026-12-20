import type {
  SubtitleRawTrack,
  YoutubeSubtitleSnapshot,
} from '@/src/types/youtube';

export function createEmptyState(): YoutubeSubtitleSnapshot {
  return {
    videoId: '',
    title: '',
    enabled: false,
    status: 'idle',
    error: null,
    tracks: [],
    selectedTrackId: null,
    languageCode: null,
    trackKind: null,
    cues: [],
    sentenceCount: 0,
    translatedCount: 0,
  };
}

export function sameRawTracks(
  a: readonly SubtitleRawTrack[],
  b: readonly SubtitleRawTrack[],
): boolean {
  if (a.length !== b.length) return false;
  return a.every((track, index) => {
    const other = b[index];
    return Boolean(
      other &&
        track.id === other.id &&
        track.kind === other.kind &&
        track.languageCode === other.languageCode &&
        track.name === other.name,
    );
  });
}

