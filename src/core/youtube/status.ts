import type { YoutubeSubtitleSnapshot } from '@/src/types/youtube';

/** 将字幕会话状态转成播放器菜单与 Popup 可复用的简短中文提示。 */
export function describeYoutubeStatus(snapshot: YoutubeSubtitleSnapshot | null): string {
  if (!snapshot) return '正在读取视频字幕…';
  if (!snapshot.enabled) return '双语字幕已关闭';
  switch (snapshot.status) {
    case 'error':
      return snapshot.error ?? '字幕不可用';
    case 'idle':
      return snapshot.tracks.length === 0 ? '正在读取视频字幕轨道…' : '等待播放器就绪…';
    case 'loading':
      return snapshot.tracks.length === 0 ? '正在读取字幕轨道…' : '正在加载字幕…';
    case 'ready':
      return '字幕已加载，准备翻译…';
    case 'translating':
      return `正在翻译字幕 ${snapshot.translatedCount}/${snapshot.sentenceCount}`;
    case 'translated':
      return snapshot.sentenceCount > 0
        ? `双语字幕已就绪 · ${snapshot.sentenceCount} 句`
        : '双语字幕已就绪';
    default:
      return '';
  }
}
