/** YouTube 域名与视频路由判断（watch / shorts / live）。 */
export function isYouTubeHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === 'youtube.com' || host.endsWith('.youtube.com');
}

export function readVideoIdFromUrl(href: string): string {
  try {
    const url = new URL(href);
    if (!isYouTubeHost(url.hostname)) return '';
    if (url.pathname === '/watch') return url.searchParams.get('v') ?? '';
    const match = /^\/(?:shorts|live)\/([^/?#]+)/.exec(url.pathname);
    return match?.[1] ?? '';
  } catch {
    return '';
  }
}

export function isYouTubeVideoUrl(href: string): boolean {
  return readVideoIdFromUrl(href) !== '';
}
