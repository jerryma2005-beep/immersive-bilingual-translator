import type { IPdfLayoutTranslator } from '@/src/types/pdf';
import type { Settings } from '@/src/types/settings';
import { LocalPdfLayoutTranslator } from './local-translator';
import { ServicePdfLayoutTranslator } from './service-translator';

export function createPdfLayoutTranslator(settings: Settings): IPdfLayoutTranslator {
  if (settings.pdf.layoutMode === 'service') {
    return new ServicePdfLayoutTranslator(settings.pdf.localServiceUrl);
  }
  return new LocalPdfLayoutTranslator();
}
