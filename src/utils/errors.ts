import type { MessageErrorCode } from '@/src/types/messages';

/** 带有稳定错误码的业务异常，Background 会把它序列化回前台。 */
export class AppError extends Error {
  readonly code: MessageErrorCode;

  constructor(code: MessageErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
    this.code = code;
  }
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return '未知错误';
}
