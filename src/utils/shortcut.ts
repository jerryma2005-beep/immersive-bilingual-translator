export interface ShortcutEventLike {
  key: string;
  code?: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS']);

const CODE_KEYS: Record<string, string> = {
  Space: 'Space',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
};

/** 使用物理键位兜底，避免 macOS 上 Option+字母 产生的特殊字符影响快捷键。 */
function keyFromEvent(event: ShortcutEventLike): string {
  const code = event.code ?? '';
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1] ?? '';
  const digit = /^Digit(\d)$/.exec(code);
  if (digit) return digit[1] ?? '';
  const named = CODE_KEYS[code];
  if (named) return named;
  if (event.key === ' ') return 'Space';
  if (event.key.length === 1) return event.key.toUpperCase();
  return event.key;
}

/** 将 KeyboardEvent 转成持久化字符串；无法作为快捷键时返回 null。 */
export function formatShortcutFromEvent(
  event: ShortcutEventLike,
  modifierOnly = false,
): string | null {
  const modifiers: string[] = [];
  if (event.ctrlKey) modifiers.push('Control');
  if (event.altKey) modifiers.push('Alt');
  if (event.shiftKey) modifiers.push('Shift');
  if (event.metaKey) modifiers.push('Meta');

  if (modifierOnly) {
    return MODIFIER_KEYS.has(event.key) && modifiers.length === 1
      ? (modifiers[0] ?? null)
      : null;
  }

  // 组合键模式：单独按下修饰键时继续等待后续按键。
  if (MODIFIER_KEYS.has(event.key)) return null;
  if (!event.key) return null;
  const key = keyFromEvent(event);

  const isFunctionKey = /^F([1-9]|1[0-2])$/.test(key);
  if (modifiers.length === 0 && !isFunctionKey) return null;
  return [...modifiers, key].join('+');
}

/** 比较快捷键时忽略大小写与修饰键顺序差异（供阶段 3 keydown 监听使用）。 */
export function matchesShortcut(event: ShortcutEventLike, shortcut: string): boolean {
  if (!shortcut) return false;
  const parts = shortcut.split('+');
  const key = parts.at(-1);
  if (!key) return false;
  const modifiers = new Set(parts.slice(0, -1).map((part) => part.toLowerCase()));
  const eventKey = keyFromEvent(event).toLowerCase();
  return (
    key.toLowerCase() === eventKey &&
    modifiers.has('control') === event.ctrlKey &&
    modifiers.has('alt') === event.altKey &&
    modifiers.has('shift') === event.shiftKey &&
    modifiers.has('meta') === event.metaKey
  );
}
