export interface LanguageOption {
  value: string;
  label: string;
}

export const TARGET_LANGUAGES: readonly LanguageOption[] = [
  { value: 'zh-CN', label: '简体中文' },
  { value: 'zh-TW', label: '繁體中文' },
  { value: 'en', label: 'English' },
  { value: 'ja', label: '日本語' },
  { value: 'ko', label: '한국어' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'es', label: 'Español' },
  { value: 'ru', label: 'Русский' },
];

export const SOURCE_LANGUAGES: readonly LanguageOption[] = [
  { value: 'auto', label: '自动检测' },
  ...TARGET_LANGUAGES.filter((language) => language.value !== 'zh-TW'),
];
