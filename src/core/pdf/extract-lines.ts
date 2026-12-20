export interface PdfTextStyleLike {
  ascent: number;
  descent: number;
  vertical: boolean;
  fontFamily: string;
}

export interface PdfTextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  fontName: string;
  hasEOL?: boolean;
}

/** 一页中经 PDF.js viewport 变换后的原始文本行（供段落合并使用）。 */
export interface RawPdfLine {
  pageIndex: number;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  baseline: number;
  fontSize: number;
  fontFamilies: string[];
  bold: boolean;
}

export interface RawPdfPage {
  index: number;
  width: number;
  height: number;
  lines: RawPdfLine[];
}

interface Piece {
  text: string;
  x: number;
  width: number;
  baseline: number;
  fontSize: number;
  boxHeight: number;
  fontFamily: string;
  bold: boolean;
  hasEOL: boolean;
}

interface LineBuilder {
  baseline: number;
  pieces: Piece[];
}

interface ViewportLike {
  width: number;
  height: number;
  transform: number[];
}

/** 判断 PDF.js TextContent.items 中的元素是否是带文本的 TextItem（跳过 marked content）。 */
export function isPdfTextItem(item: unknown): item is PdfTextItemLike {
  if (typeof item !== 'object' || item === null) return false;
  const candidate = item as Partial<PdfTextItemLike>;
  return (
    typeof candidate.str === 'string' &&
    Array.isArray(candidate.transform) &&
    typeof candidate.width === 'number'
  );
}

/** 将 PDF 用户空间中的文本矩阵乘以 viewport 矩阵，得到左上角原点的页面坐标。 */
function multiplyMatrices(viewport: number[], item: number[]): number[] {
  const [a, b, c, d, e, f] = viewport;
  const [ia, ib, ic, id, ie, iff] = item;
  if (
    a === undefined || b === undefined || c === undefined || d === undefined ||
    e === undefined || f === undefined || ia === undefined || ib === undefined ||
    ic === undefined || id === undefined || ie === undefined || iff === undefined
  ) {
    return [0, 0, 0, 0, 0, 0];
  }
  return [
    a * ia + c * ib,
    b * ia + d * ib,
    a * ic + c * id,
    b * ic + d * id,
    a * ie + c * iff + e,
    b * ie + d * iff + f,
  ];
}

function buildPiece(
  item: PdfTextItemLike,
  styles: Record<string, PdfTextStyleLike>,
  viewportMatrix: number[],
): Piece | null {
  const text = item.str.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
  if (!text.trim()) return null;
  const matrix = multiplyMatrices(viewportMatrix, item.transform);
  const x = matrix[4] ?? 0;
  const baseline = matrix[5] ?? 0;
  const fontSize = Math.hypot(matrix[2] ?? 0, matrix[3] ?? 0) || Math.abs(item.height) || 10;
  const style = styles[item.fontName];
  const fontFamily = style?.fontFamily ?? item.fontName ?? '';
  return {
    text,
    x,
    width: Math.max(0, item.width),
    baseline,
    fontSize,
    boxHeight: Math.max(fontSize, Math.abs(item.height) || fontSize),
    fontFamily,
    bold: /bold|black|heavy|semibold/i.test(fontFamily),
    hasEOL: item.hasEOL === true,
  };
}

function joinPieces(pieces: Piece[]): string {
  let result = '';
  pieces.forEach((piece, index) => {
    const previous = index > 0 ? pieces[index - 1] : undefined;
    if (previous) {
      const gap = piece.x - (previous.x + previous.width);
      const needsSpace =
        previous.hasEOL ||
        gap > Math.max(previous.fontSize, piece.fontSize) * 0.22;
      if (needsSpace && !/\s$/.test(result) && !/^\s/.test(piece.text)) result += ' ';
    }
    result += piece.text;
  });
  return result.replace(/\s+/g, ' ').trim();
}

function finalizeLine(pageIndex: number, builder: LineBuilder): RawPdfLine | null {
  const pieces = [...builder.pieces].sort((a, b) => a.x - b.x);
  const text = joinPieces(pieces);
  if (!text) return null;
  let x0 = Infinity;
  let x1 = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  let weight = 0;
  let fontSizeWeighted = 0;
  let boldWeight = 0;
  const fontFamilies = new Set<string>();
  for (const piece of pieces) {
    x0 = Math.min(x0, piece.x);
    x1 = Math.max(x1, piece.x + piece.width);
    top = Math.min(top, piece.baseline - piece.boxHeight);
    bottom = Math.max(bottom, piece.baseline + Math.max(1, piece.fontSize * 0.18));
    const weightForPiece = Math.max(1, piece.text.trim().length);
    weight += weightForPiece;
    fontSizeWeighted += piece.fontSize * weightForPiece;
    if (piece.bold) boldWeight += weightForPiece;
    if (piece.fontFamily) fontFamilies.add(piece.fontFamily);
  }
  return {
    pageIndex,
    text,
    x: x0,
    y: top,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, bottom - top),
    baseline: builder.baseline,
    fontSize: fontSizeWeighted / weight,
    fontFamilies: [...fontFamilies],
    bold: boldWeight / weight >= 0.5,
  };
}

/** 同一基线上的大水平间隙（如左右分栏）应拆成独立文本行，而不是拼成一行。 */
function splitAtColumnGaps(builder: LineBuilder): LineBuilder[] {
  const pieces = [...builder.pieces].sort((a, b) => a.x - b.x);
  const segments: Piece[][] = [];
  let current: Piece[] = [];
  for (const piece of pieces) {
    const previous = current[current.length - 1];
    if (previous) {
      const gap = piece.x - (previous.x + previous.width);
      const threshold = Math.max(Math.max(previous.fontSize, piece.fontSize) * 1.5, 12);
      if (gap > threshold) {
        segments.push(current);
        current = [];
      }
    }
    current.push(piece);
  }
  if (current.length > 0) segments.push(current);
  return segments.map((group) => ({
    baseline: group[0]?.baseline ?? builder.baseline,
    pieces: group,
  }));
}

/**
 * 把 PDF.js 的文本碎片按基线聚类为行，并保留原始几何信息（transform 后的坐标）。
 * 纯函数，不读写 DOM/存储，便于单测与阅读器/导出复用。
 */
export function extractPageLines(
  pageIndex: number,
  viewport: ViewportLike,
  items: PdfTextItemLike[],
  styles: Record<string, PdfTextStyleLike>,
): RawPdfLine[] {
  const pieces: Piece[] = [];
  for (const item of items) {
    const piece = buildPiece(item, styles, viewport.transform);
    if (piece) pieces.push(piece);
  }
  pieces.sort((a, b) => a.baseline - b.baseline || a.x - b.x);

  const builders: LineBuilder[] = [];
  for (const piece of pieces) {
    const tolerance = Math.max(2, piece.fontSize * 0.42);
    let builder: LineBuilder | undefined;
    for (let index = builders.length - 1; index >= 0; index -= 1) {
      const candidate = builders[index];
      if (!candidate) continue;
      if (Math.abs(candidate.baseline - piece.baseline) <= tolerance) {
        builder = candidate;
        break;
      }
      // pieces 已按基线排序，过远的行无需继续向前找。
      if (candidate.baseline < piece.baseline - tolerance * 2) break;
    }
    if (builder) builder.pieces.push(piece);
    else builders.push({ baseline: piece.baseline, pieces: [piece] });
  }

  const lines: RawPdfLine[] = [];
  for (const builder of builders) {
    for (const segment of splitAtColumnGaps(builder)) {
      const line = finalizeLine(pageIndex, segment);
      if (line) lines.push(line);
    }
  }
  lines.sort((a, b) => a.baseline - b.baseline || a.x - b.x);
  return lines;
}
