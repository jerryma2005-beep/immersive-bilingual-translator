export type HoverModifier = 'Control' | 'Alt' | 'Shift' | 'Meta';

export interface ModifierState {
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

/** 配置里保存的是 KeyboardEvent.key 风格的修饰键名；OS 键统一按 Meta 处理。 */
export function normalizeHoverModifier(value: string): HoverModifier | null {
  switch (value) {
    case 'Control':
    case 'Alt':
    case 'Shift':
    case 'Meta':
      return value;
    case 'OS':
      return 'Meta';
    default:
      return null;
  }
}

/** 仅响应真正按下修饰键的 keydown，避免 Ctrl+C 等组合键误触发悬停翻译。 */
export function modifierFromKey(key: string): HoverModifier | null {
  if (key === 'Control' || key === 'Alt' || key === 'Shift') return key;
  if (key === 'Meta' || key === 'OS') return 'Meta';
  return null;
}

export function isModifierPressed(event: ModifierState, modifier: HoverModifier): boolean {
  switch (modifier) {
    case 'Control':
      return event.ctrlKey;
    case 'Alt':
      return event.altKey;
    case 'Shift':
      return event.shiftKey;
    case 'Meta':
      return event.metaKey;
  }
}
