/** Content Script 侧：把 <img> 地址解析为 Background 可接受的远程 URL 或本地 data URL。 */
function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('读取本地图片数据失败'));
    reader.readAsDataURL(blob);
  });
}

export async function resolveImageSource(
  image: HTMLImageElement,
): Promise<{ imageUrl?: string; imageDataUrl?: string }> {
  const src = image.currentSrc || image.src || '';
  if (!src) throw new Error('图片没有可用的地址');
  let url: URL;
  try {
    url = new URL(src, location.href);
  } catch {
    throw new Error('图片地址格式不正确');
  }
  if (url.protocol === 'http:' || url.protocol === 'https:') return { imageUrl: url.href };
  if (url.protocol === 'data:') return { imageDataUrl: src };
  if (url.protocol === 'blob:') {
    const response = await fetch(url.href);
    if (!response.ok) throw new Error('读取本地 Blob 图片失败');
    return { imageDataUrl: await blobToDataUrl(await response.blob()) };
  }
  throw new Error('仅支持 http/https/data/blob 图片地址');
}
