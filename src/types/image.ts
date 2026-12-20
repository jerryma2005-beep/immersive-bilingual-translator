/** 本地 OCR 可用语言（Tesseract 模型代码）。 */
export type OcrLanguage = 'eng' | 'jpn' | 'kor';

/** 管线 B 的 OCR 来源：内置 Tesseract.js（离线）或本地 HTTP OCR 后端。 */
export type ImageOcrBackend = 'tesseract' | 'local';

/** 归一化 bbox：[ymin, xmin, ymax, xmax]，相对图片宽高 0–1。 */
export type ImageBbox = [number, number, number, number];

export type ImageTextDirection = 'horizontal' | 'vertical';

/** 管线统一的文字块结构（Vision 返回 / OCR+翻译组合均在 Background 归一化为此结构）。 */
export interface ImageTextBlock {
  bbox: ImageBbox;
  original_text: string;
  translated_text: string;
  direction: ImageTextDirection;
  /** #RRGGBB 或 null（由渲染器根据背景采样自动选择）。 */
  bg_color: string | null;
  text_color: string | null;
}

/** Background `image/translate` 响应：带无 CORS 污染的图片 data URL + 翻译块。 */
export interface ImageTranslateResult {
  imageDataUrl: string;
  width: number;
  height: number;
  blocks: ImageTextBlock[];
  pipeline: 'vision' | 'ocr' | 'local';
  model: string;
}

/** Tesseract 输出经 offscreen 归一化的像素坐标文字块。 */
export interface OcrPixelBlock {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  text: string;
  confidence: number;
  direction?: ImageTextDirection;
}

export interface OcrRunRequest {
  requestId: string;
  imageDataUrl: string;
  languages: OcrLanguage[];
}

export interface OcrRunResponse {
  blocks: OcrPixelBlock[];
}

/** Background ↔ offscreen OCR 文档的内部类型化协议。 */
export interface OffscreenMessageMap {
  'ocr/run': { request: OcrRunRequest; response: OcrRunResponse };
  'ocr/cancel': { request: { requestId: string }; response: { cancelled: boolean } };
}

export type OffscreenMessageType = keyof OffscreenMessageMap;

export interface OffscreenResponse<T> {
  ok: boolean;
  data?: T;
  error?: string;
}
