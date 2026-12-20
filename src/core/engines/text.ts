const BREAK_MARKERS = [
  '\n\n',
  '\n',
  '。',
  '！',
  '？',
  '. ',
  '! ',
  '? ',
  '；',
  '; ',
  '，',
  ', ',
  ' ',
];

/**
 * 按接近上限的自然边界切片，尽量保留完整句子。
 * 结果拼回原文应当等于原文（仅用于翻译时保留分隔符）。
 */
export function splitTextIntoChunks(text: string, maxChars: number): string[] {
  const limit = Math.max(100, Math.floor(maxChars));
  if (text.length <= limit) return [text];
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(text.length, start + limit);
    if (end < text.length) {
      const window = text.slice(start, end);
      let bestCut = -1;
      for (const marker of BREAK_MARKERS) {
        const index = window.lastIndexOf(marker);
        if (index > window.length * 0.45) {
          bestCut = Math.max(bestCut, index + marker.length);
        }
      }
      if (bestCut > 0) end = start + bestCut;
      // 不要把代理对从中间切开。
      if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1] ?? '')) end -= 1;
      if (end <= start) end = Math.min(text.length, start + limit);
    }
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

export function joinTranslatedChunks(chunks: string[], targetLang: string): string {
  if (chunks.length <= 1) return chunks[0] ?? '';
  const needsSpace = !/^(zh|ja|ko)/i.test(targetLang);
  return chunks.join(needsSpace ? ' ' : '');
}

const LANGUAGE_NAMES: Record<string, string> = {
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  zh: '中文',
  en: 'English',
  ja: '日本語',
  ko: '한국어',
  fr: 'Français',
  de: 'Deutsch',
  es: 'Español',
  ru: 'Русский',
};

export function getLanguageName(code: string): string {
  return LANGUAGE_NAMES[code] ?? code;
}

const HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
};

/** 让会解析 HTML 的翻译接口把标点当作文本而不是标签。 */
export function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/** 解码翻译接口返回的 HTML 实体（只解一次，未知实体原样保留）。 */
export function decodeHtmlEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower in HTML_ENTITIES) return HTML_ENTITIES[lower] ?? match;
    const code =
      lower.startsWith('#x')
        ? Number.parseInt(lower.slice(2), 16)
        : lower.startsWith('#')
          ? Number.parseInt(lower.slice(1), 10)
          : Number.NaN;
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
    try {
      return String.fromCodePoint(code);
    } catch {
      return match;
    }
  });
}

export function normalizeMicrosoftLanguage(code: string): string {
  switch (code.toLowerCase()) {
    case 'zh-cn':
    case 'zh-hans':
      return 'zh-Hans';
    case 'zh-tw':
    case 'zh-hant':
      return 'zh-Hant';
    case 'auto':
      return '';
    default:
      return code;
  }
}

export interface PackedBatch {
  texts: string[];
  start: number;
  end: number;
}

/** 按字符上限和最大条数把段落顺序打包，不改变顺序。 */
export function packBatches(
  texts: readonly string[],
  charLimit: number,
  maxItems: number,
): PackedBatch[] {
  const batches: PackedBatch[] = [];
  let start = 0;
  while (start < texts.length) {
    let end = start;
    let chars = 0;
    while (end < texts.length && end - start < maxItems) {
      const length = texts[end]?.length ?? 0;
      if (end > start && chars + length > charLimit) break;
      chars += length;
      end += 1;
    }
    if (end === start) end = start + 1;
    batches.push({ texts: texts.slice(start, end), start, end });
    start = end;
  }
  return batches;
}
