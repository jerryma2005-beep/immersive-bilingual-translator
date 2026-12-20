import {
  Captions,
  FileText,
  Image as ImageIcon,
  Globe2,
  Keyboard,
  Palette,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

export type SectionId = 'engines' | 'appearance' | 'shortcuts' | 'sites' | 'pdf' | 'youtube' | 'image';

export interface SectionMeta {
  id: SectionId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const SECTION_META: readonly SectionMeta[] = [
  {
    id: 'engines',
    label: '翻译引擎',
    description: '选择 Google / Microsoft / DeepSeek 内核，配置密钥、模型与请求调度。',
    icon: Globe2,
  },
  {
    id: 'appearance',
    label: '双语样式',
    description: '调整译文在网页中的视觉呈现、显示模式、颜色与字号。',
    icon: Palette,
  },
  {
    id: 'shortcuts',
    label: '快捷键',
    description: '按下组合键即可切换双语、翻译整页或在悬停段落时翻译。',
    icon: Keyboard,
  },
  {
    id: 'sites',
    label: '网站规则',
    description: '用黑名单或白名单决定哪些网站启用翻译，规则仅保存在本机。',
    icon: ShieldCheck,
  },
  {
    id: 'pdf',
    label: 'PDF',
    description: '选择本地排版模式、导出样式，并预留本地高精度排版服务地址。',
    icon: FileText,
  },
  {
    id: 'youtube',
    label: 'YouTube 字幕',
    description: '调整双语字幕的开关、主副顺序、字号、颜色、背景遮罩与垂直位置。',
    icon: Captions,
  },
  {
    id: 'image',
    label: '图片与漫画',
    description: '选择 Vision 或本地 OCR 管线，配置离线 Tesseract / 本地服务地址与漫画横竖排。',
    icon: ImageIcon,
  },
];

export function isSectionId(value: string): value is SectionId {
  return SECTION_META.some((section) => section.id === value);
}
