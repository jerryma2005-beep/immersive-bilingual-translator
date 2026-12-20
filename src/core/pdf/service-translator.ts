import type {
  IPdfLayoutTranslator,
  PdfTranslateOptions,
} from '@/src/types/pdf';
import { AppError } from '@/src/utils/errors';

/**
 * 阶段 4 模式 B 的接口适配层（预留）。
 * 配置与 IPdfLayoutTranslator 契约已经就绪；具体 PDFMathTranslate / BabelDOC REST
 * 后端协议需要 Background 代理与本地服务端对接，当前明确返回可读错误而不伪造成功。
 */
export class ServicePdfLayoutTranslator implements IPdfLayoutTranslator {
  readonly mode = 'service' as const;

  constructor(readonly endpoint: string) {}

  async translateDocument(
    _file: File | ArrayBuffer | Uint8Array,
    _options: PdfTranslateOptions,
  ): Promise<Blob> {
    throw new AppError(
      'NOT_IMPLEMENTED',
      `本地高精度排版服务（${this.endpoint}）的适配层已预留，具体后端协议尚未接入；请先在 Options → PDF 中选择「本地排版」。`,
    );
  }
}
