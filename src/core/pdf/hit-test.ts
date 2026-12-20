import type { PdfDocumentModel, PdfParagraph } from '@/src/types/pdf';

/** 在页面坐标（viewport scale = 1 的左上角原点）中查找命中的最小段落 BBox。 */
export function findParagraphAtPoint(
  model: PdfDocumentModel,
  pageIndex: number,
  x: number,
  y: number,
  tolerance = 4,
): PdfParagraph | null {
  const page = model.pages[pageIndex];
  if (!page) return null;
  let best: PdfParagraph | null = null;
  let bestArea = Infinity;
  for (const paragraph of page.paragraphs) {
    const { bbox } = paragraph;
    const inside =
      x >= bbox.x - tolerance &&
      x <= bbox.x + bbox.width + tolerance &&
      y >= bbox.y - tolerance &&
      y <= bbox.y + bbox.height + tolerance;
    if (!inside) continue;
    const area = bbox.width * bbox.height;
    if (area < bestArea) {
      best = paragraph;
      bestArea = area;
    }
  }
  return best;
}
