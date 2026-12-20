import type { SubtitleExportInput, SubtitleExportOptions } from '@/src/types/youtube';

/** 过滤 Windows/macOS 非法文件名字符并限制长度。 */
export function sanitizeFilenameSegment(input: string, maxLength = 80): string {
  const cleaned = input
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')
    .trim();
  const shortened = Array.from(cleaned).slice(0, maxLength).join('').trim();
  return shortened || 'YouTube视频';
}

function sanitizeLanguageCode(code: string): string {
  const cleaned = code.replace(/[^A-Za-z0-9_-]/g, '');
  return cleaned || 'und';
}

export function buildSubtitleFilename(
  input: Pick<SubtitleExportInput, 'title' | 'targetLanguageCode' | 'sourceLanguageCode'>,
  options: Pick<SubtitleExportOptions, 'format' | 'content'>,
): string {
  const title = sanitizeFilenameSegment(input.title);
  const language =
    options.content === 'original' ? input.sourceLanguageCode : input.targetLanguageCode;
  const label =
    options.content === 'bilingual' ? '双语' : options.content === 'translation' ? '译文' : '原文';
  return `${title}_${sanitizeLanguageCode(language)}_${label}.${options.format}`;
}

