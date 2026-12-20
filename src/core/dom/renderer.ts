import type { StyleSettings } from '@/src/types/settings';

export interface SavedDisplayStyle {
  value: string;
  priority: string;
}

export function saveDisplayStyle(element: HTMLElement): SavedDisplayStyle {
  return {
    value: element.style.getPropertyValue('display'),
    priority: element.style.getPropertyPriority('display'),
  };
}

export function setOriginalHidden(
  element: HTMLElement,
  saved: SavedDisplayStyle,
  hidden: boolean,
): void {
  if (hidden) {
    element.style.setProperty('display', 'none', 'important');
    return;
  }
  element.style.removeProperty('display');
  if (saved.value) element.style.setProperty('display', saved.value, saved.priority);
}

export function setTranslationVisible(element: HTMLElement, visible: boolean): void {
  element.style.setProperty('display', visible ? 'block' : 'none', 'important');
}

function resetThemeProperties(element: HTMLElement): void {
  const names = [
    'color', 'font-size', 'line-height', 'margin-top', 'margin-bottom', 'padding',
    'border-left', 'border-radius', 'text-decoration-line', 'text-decoration-style',
    'text-decoration-color', 'text-underline-offset', 'text-decoration-thickness',
    'background-color', 'filter', 'cursor', 'opacity',
  ];
  for (const name of names) element.style.removeProperty(name);
}

/** 主题、颜色、字号全部用内联样式施加，不向宿主页面注入样式表。 */
export function applyTranslationTheme(element: HTMLElement, style: StyleSettings): void {
  resetThemeProperties(element);
  element.dataset.mitTheme = style.theme;
  element.style.color = style.translationColor;
  element.style.fontSize = `${style.fontSize}px`;
  element.style.lineHeight = '1.65';
  element.style.marginTop = '0.4em';
  element.style.marginBottom = '0.15em';
  element.style.whiteSpace = 'pre-wrap';
  element.style.overflowWrap = 'anywhere';
  element.style.letterSpacing = 'normal';
  element.style.fontStyle = 'normal';
  element.style.fontWeight = '400';
  element.style.textTransform = 'none';
  element.style.textAlign = 'inherit';

  switch (style.theme) {
    case 'bar':
      element.style.borderLeft = `3px solid ${style.translationColor}`;
      element.style.paddingLeft = '12px';
      break;
    case 'underline':
      element.style.textDecorationLine = 'underline';
      element.style.textDecorationStyle = 'dashed';
      element.style.textDecorationColor = style.translationColor;
      element.style.textUnderlineOffset = '4px';
      element.style.textDecorationThickness = '1px';
      break;
    case 'highlight':
      element.style.backgroundColor = `${style.translationColor}1c`;
      element.style.borderRadius = '6px';
      element.style.padding = '2px 6px';
      break;
    case 'blur':
      element.style.cursor = 'help';
      element.style.filter = 'blur(4px)';
      break;
    case 'muted':
    default:
      break;
  }
}

function bindBlurPeek(element: HTMLElement): void {
  element.addEventListener('mouseenter', () => {
    if (element.dataset.mitTheme === 'blur') element.style.filter = 'none';
  });
  element.addEventListener('mouseleave', () => {
    if (element.dataset.mitTheme === 'blur') element.style.filter = 'blur(4px)';
  });
}

export function createTranslationElement(text: string, style: StyleSettings): HTMLElement {
  const element = document.createElement('font');
  element.className = 'my-immersive-trans';
  element.dataset.mitTranslation = 'true';
  element.setAttribute('aria-hidden', 'false');
  element.textContent = text;
  element.style.boxSizing = 'border-box';
  element.style.width = 'auto';
  element.style.maxWidth = '100%';
  element.style.fontFamily = 'inherit';
  element.style.visibility = 'visible';
  element.style.position = 'static';
  element.style.float = 'none';
  element.style.textIndent = '0';
  element.style.wordBreak = 'normal';
  bindBlurPeek(element);
  applyTranslationTheme(element, style);
  return element;
}
