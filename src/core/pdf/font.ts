import { browser } from 'wxt/browser';

const BUNDLED_FONT_PATH = '/fonts/NotoSansSC-Regular-subset.ttf';

/** 读取随扩展打包的 Noto Sans SC 子集字体（仅本地扩展资源，不访问外网）。 */
export async function loadBundledPdfFont(): Promise<Uint8Array> {
  const response = await fetch(browser.runtime.getURL(BUNDLED_FONT_PATH));
  if (!response.ok) {
    throw new Error(`加载内置中文字体失败（HTTP ${response.status}）`);
  }
  return new Uint8Array(await response.arrayBuffer());
}
