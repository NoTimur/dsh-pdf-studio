/** Stable, user-presentable failures for PDF Studio operations. */

export type PdfStudioErrorCode =
  | 'BAD_REQUEST'
  | 'PROJECT_NOT_FOUND'
  | 'SOURCE_NOT_FOUND'
  | 'CONFLICT'
  | 'INVALID_PROJECT'
  | 'INVALID_PDF'
  | 'ENCRYPTED_PDF'
  | 'UNSUPPORTED_MEDIA'
  | 'TOO_LARGE'
  | 'NO_PAGES'
  | 'EXPORT_FAILED'
  | 'INTERNAL'

const STATUS_BY_CODE: Record<PdfStudioErrorCode, number> = {
  BAD_REQUEST: 400,
  PROJECT_NOT_FOUND: 404,
  SOURCE_NOT_FOUND: 404,
  CONFLICT: 409,
  INVALID_PROJECT: 422,
  INVALID_PDF: 422,
  ENCRYPTED_PDF: 422,
  UNSUPPORTED_MEDIA: 415,
  TOO_LARGE: 413,
  NO_PAGES: 422,
  EXPORT_FAILED: 422,
  INTERNAL: 500,
}

export class PdfStudioError extends Error {
  readonly code: PdfStudioErrorCode
  readonly status: number

  constructor(code: PdfStudioErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options)
    this.name = 'PdfStudioError'
    this.code = code
    this.status = STATUS_BY_CODE[code]
  }
}

export function isPdfStudioError(error: unknown): error is PdfStudioError {
  return error instanceof PdfStudioError
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
