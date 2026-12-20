/** DeepSeek 批量翻译协议：XML 编号为主、等长 JSON 数组为兼容兜底。 */

export class BatchFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BatchFormatError';
  }
}

export function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function decodeXmlText(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (match, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'amp') return '&';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    const code =
      lower.startsWith('#x')
        ? Number.parseInt(lower.slice(2), 16)
        : Number.parseInt(lower.slice(1), 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return match;
    try {
      return String.fromCodePoint(code);
    } catch {
      return match;
    }
  });
}

function stripCodeFence(content: string): string {
  return content
    .trim()
    .replace(/^```(?:xml|json|html|text)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

function parseXmlBatch(content: string, expectedCount: number): string[] {
  const trimmed = stripCodeFence(content);
  const pattern = /<t\s+id\s*=\s*["']?(\d+)["']?\s*>([\s\S]*?)<\/t>/gi;
  const found = new Map<number, string>();
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(trimmed))) {
    const id = Number(match[1]);
    if (!Number.isInteger(id) || id < 1 || id > expectedCount) {
      throw new BatchFormatError(`返回了越界的段落编号 ${String(match[1])}`);
    }
    if (found.has(id)) throw new BatchFormatError(`段落编号 ${id} 重复`);
    const value = decodeXmlText(match[2] ?? '').trim();
    if (!value) throw new BatchFormatError(`段落 ${id} 的译文为空`);
    found.set(id, value);
  }
  if (found.size !== expectedCount) {
    throw new BatchFormatError(`译文数量不匹配：期望 ${expectedCount}，实际 ${found.size}`);
  }
  return Array.from({ length: expectedCount }, (_value, index) => {
    const item = found.get(index + 1);
    if (item === undefined) throw new BatchFormatError(`缺少段落 ${index + 1}`);
    return item;
  });
}

function parseJsonBatch(content: string, expectedCount: number): string[] | null {
  try {
    const parsed: unknown = JSON.parse(stripCodeFence(content));
    const list = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' &&
          parsed !== null &&
          Array.isArray((parsed as { translations?: unknown }).translations)
        ? (parsed as { translations: unknown[] }).translations
        : null;
    if (!list || list.length !== expectedCount) return null;
    if (!list.every((item): item is string => typeof item === 'string' && item.trim().length > 0)) {
      return null;
    }
    return list.map((item) => item.trim());
  } catch {
    return null;
  }
}

/** 必须返回与 expectedCount 一一对应的非空译文；否则抛 BatchFormatError 触发逐段降级。 */
export function parseBatchContent(content: string, expectedCount: number): string[] {
  let xmlError: unknown;
  try {
    return parseXmlBatch(content, expectedCount);
  } catch (error) {
    xmlError = error;
  }
  const json = parseJsonBatch(content, expectedCount);
  if (json) return json;
  throw new BatchFormatError(
    xmlError instanceof Error ? xmlError.message : '批量译文格式异常',
  );
}
