import fontkit from '@pdf-lib/fontkit';
import {
  PDFDocument,
  rgb,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type {
  PdfDocumentModel,
  PdfParagraph,
  PdfProgressListener,
  PdfRect,
} from '@/src/types/pdf';
import { composeTocLine, fitTextToBox, textPadding } from './text-layout';

export interface ExportLocalPdfOptions {
  originalBytes: Uint8Array;
  model: PdfDocumentModel;
  translations: ReadonlyMap<string, string>;
  fontBytes: Uint8Array;
  onProgress?: PdfProgressListener;
}

interface EmbeddedFont {
  font: PDFFont;
  characterSet: Set<number>;
}

async function embedChineseFont(
  document: PDFDocument,
  fontBytes: Uint8Array,
): Promise<EmbeddedFont> {
  document.registerFontkit(fontkit);
  // 随扩展打包的字体已用 fontTools 预裁剪为轻量 GB2312/拉丁/符号子集。
  // pdf-lib 的二次 subset 在该 Noto Sans SC 字体上会丢失部分字形（渲染缺字），因此直接完整嵌入该子集文件。
  // 同时关闭会触发 locl 等替换的默认 OpenType shaping：否则该字体会把数字替换成全角字形，
  // 导致 PDF 中数字间距过大、复制文本时数字甚至被映射为希腊扩展字符。
  const font = await document.embedFont(fontBytes, {
    subset: false,
    features: {
      liga: false,
      clig: false,
      calt: false,
      ccmp: false,
      locl: false,
      kern: false,
    },
  });
  return { font, characterSet: new Set(font.getCharacterSet()) };
}

function toPdfRect(
  bbox: PdfRect,
  modelWidth: number,
  modelHeight: number,
  pageWidth: number,
  pageHeight: number,
): PdfRect {
  const scaleX = pageWidth / Math.max(1, modelWidth);
  const scaleY = pageHeight / Math.max(1, modelHeight);
  const width = bbox.width * scaleX;
  const height = bbox.height * scaleY;
  return {
    x: bbox.x * scaleX,
    y: pageHeight - (bbox.y * scaleY + height),
    width,
    height,
  };
}

function drawParagraphTranslation(
  page: PDFPage,
  paragraph: PdfParagraph,
  rect: PdfRect,
  translation: string,
  embedded: EmbeddedFont,
): void {
  const preparedText =
    paragraph.kind === 'toc' && paragraph.tocPageLabel
      ? composeTocLine(
          translation,
          paragraph.tocPageLabel,
          embedded.font,
          embedded.characterSet,
          Math.max(4, rect.width - textPadding(rect.height) * 2),
          paragraph.fontSize,
        )
      : translation;
  const fitted = fitTextToBox(
    preparedText,
    embedded.font,
    embedded.characterSet,
    rect.width,
    rect.height,
    paragraph.fontSize,
  );
  if (fitted.lines.length === 0) return;
  const top = rect.y + rect.height - fitted.padding;
  const x = rect.x + fitted.padding;
  const color = paragraph.kind === 'heading' ? rgb(0.12, 0.15, 0.28) : rgb(0.08, 0.1, 0.16);
  fitted.lines.forEach((line, index) => {
    const baseline = top - fitted.fontSize * 0.92 - index * fitted.lineHeight;
    page.drawText(line, {
      x,
      y: baseline,
      size: fitted.fontSize,
      font: embedded.font,
      color,
    });
  });
}

/** 在原始 PDF 页面副本上做“遮罩原段落 + 写入译文”的单语保留排版版本。 */
export async function buildTranslatedPdf(
  originalBytes: Uint8Array,
  model: PdfDocumentModel,
  translations: ReadonlyMap<string, string>,
  fontBytes: Uint8Array,
  onProgress?: PdfProgressListener,
): Promise<Uint8Array> {
  const document = await PDFDocument.load(new Uint8Array(originalBytes));
  const embedded = await embedChineseFont(document, fontBytes);
  const pages = document.getPages();
  for (let index = 0; index < model.pages.length; index += 1) {
    const pageModel = model.pages[index];
    const page = pages[index];
    if (!pageModel || !page) continue;
    const { width: pageWidth, height: pageHeight } = page.getSize();
    for (const paragraph of pageModel.paragraphs) {
      const translation = translations.get(paragraph.id)?.trim();
      if (paragraph.locked || !translation) continue;
      const rect = toPdfRect(
        paragraph.bbox,
        pageModel.width,
        pageModel.height,
        pageWidth,
        pageHeight,
      );
      const padX = Math.min(1.5, Math.max(0.4, rect.width * 0.01));
      const padY = Math.min(1.2, Math.max(0.3, rect.height * 0.03));
      page.drawRectangle({
        x: Math.max(0, rect.x - padX),
        y: Math.max(0, rect.y - padY),
        width: Math.min(pageWidth, rect.width + padX * 2),
        height: Math.min(pageHeight, rect.height + padY * 2),
        color: rgb(1, 1, 1),
        opacity: 1,
      });
      drawParagraphTranslation(page, paragraph, rect, translation, embedded);
    }
    onProgress?.({
      phase: 'rendering',
      completed: index + 1,
      total: model.pages.length,
      message: `重排 PDF ${index + 1}/${model.pages.length} 页`,
    });
  }
  return document.save();
}

/** 阶段 4 模式 A 的本地导出入口：纯译文单语原位排版 PDF（不包含原始页面）。 */
export async function exportLocalPdf(options: ExportLocalPdfOptions): Promise<Uint8Array> {
  return buildTranslatedPdf(
    options.originalBytes,
    options.model,
    options.translations,
    options.fontBytes,
    options.onProgress,
  );
}
