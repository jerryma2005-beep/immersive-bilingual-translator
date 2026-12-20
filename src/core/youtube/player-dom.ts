/** 优先当前主播放器 / Shorts 播放器；最后回退到第一个 .html5-video-player。 */
export function findYouTubePlayer(): HTMLElement | null {
  const movie = document.getElementById('movie_player');
  if (movie?.classList.contains('html5-video-player')) return movie;
  const shorts = document.querySelector<HTMLElement>(
    '#shorts-player.html5-video-player, #shorts-player .html5-video-player',
  );
  if (shorts) return shorts;
  return document.querySelector<HTMLElement>('.html5-video-player');
}
