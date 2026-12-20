import { AppError, getErrorMessage } from '@/src/utils/errors';

export function describePdfError(error: unknown): string {
  const message = getErrorMessage(error);
  if (/InvalidPDF|Invalid PDF|InvalidPDFException/i.test(message)) {
    return '无法打开 PDF：文件可能损坏、加密或不是标准 PDF。';
  }
  if (/encrypted/i.test(message)) {
    return '该 PDF 已加密，请先解除密码保护后再导入。';
  }
  return message || 'PDF 处理失败';
}

export function isCancelled(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof AppError && error.code === 'CANCELLED')
  );
}

export function decodeBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function triggerDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
