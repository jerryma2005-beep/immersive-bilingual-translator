import { isHoverImageEligible } from './manga-scanner';

/** 供右键菜单 / Popup 按 srcUrl 查找当前页图片：优先可见的匹配项，其次首个匹配项。 */
export function findImageBySrc(srcUrl: string, baseHref: string): HTMLImageElement | null {
  let targetUrl = srcUrl;
  try {
    targetUrl = new URL(srcUrl, baseHref).href;
  } catch {
    targetUrl = srcUrl;
  }
  let fallback: HTMLImageElement | null = null;
  for (const image of document.querySelectorAll<HTMLImageElement>('img')) {
    if (image.closest('my-immersive-root, my-immersive-image-ui')) continue;
    const candidates = [image.currentSrc, image.src].filter(Boolean);
    const matched = candidates.some((src) => {
      if (src === srcUrl || src === targetUrl) return true;
      try {
        return new URL(src, baseHref).href === targetUrl;
      } catch {
        return false;
      }
    });
    if (!matched) continue;
    if (!fallback) fallback = image;
    const rect = image.getBoundingClientRect();
    if (rect.width > 1 && rect.height > 1) return image;
  }
  return fallback;
}

/** 「翻译本页图片」：按文档顺序取前 limit 张 >150×150 的图片。 */
export function collectPageImages(limit: number): HTMLImageElement[] {
  return [...document.querySelectorAll<HTMLImageElement>('img')]
    .filter((image) => isHoverImageEligible(image))
    .slice(0, limit);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      'input,textarea,select,[contenteditable="true"],[contenteditable=""],[contenteditable="plaintext-only"],[role="textbox"]',
    ),
  );
}
