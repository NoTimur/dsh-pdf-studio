/** Same-origin HTTP API for PDF Studio. Admitted by DSH's authenticated WebServer route policy. */
import type { IncomingMessage, ServerResponse } from 'node:http'
import { PdfStudioError, errorMessage } from '../shared/errors'
import { MAX_PDF_BYTES, MAX_PROJECT_JSON_BYTES, type Project } from '../shared/types'
import { isRecord } from '../shared/model'
import { PdfStudioService } from './service'

export const API_PREFIX = '/pdf-studio-api'

interface RouteLogger {
  warn?(message: string, error?: unknown): void
}

const NO_STORE = {
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  const body = JSON.stringify(value)
  response.writeHead(status, {
    ...NO_STORE,
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  })
  response.end(body)
}

function sendError(response: ServerResponse, error: unknown): void {
  if (error instanceof PdfStudioError) {
    sendJson(response, error.status, { error: { code: error.code, message: error.message } })
    return
  }
  sendJson(response, 500, { error: { code: 'INTERNAL', message: errorMessage(error) } })
}

function contentDisposition(kind: 'inline' | 'attachment', filename: string): string {
  const fallback = filename.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_').slice(0, 180)
  return `${kind}; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
}

async function readBody(request: IncomingMessage, limit: number): Promise<Uint8Array> {
  const declared = Number(request.headers['content-length'])
  if (Number.isFinite(declared) && declared > limit) {
    request.resume()
    throw new PdfStudioError('TOO_LARGE', `The request body is larger than the ${Math.round(limit / (1024 * 1024))} MB limit.`)
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array)
    total += buffer.byteLength
    if (total > limit) {
      request.resume()
      throw new PdfStudioError('TOO_LARGE', `The request body is larger than the ${Math.round(limit / (1024 * 1024))} MB limit.`)
    }
    chunks.push(buffer)
  }
  return new Uint8Array(Buffer.concat(chunks))
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const bytes = await readBody(request, MAX_PROJECT_JSON_BYTES)
  if (bytes.byteLength === 0) return {}
  try {
    return JSON.parse(Buffer.from(bytes).toString('utf8')) as unknown
  } catch {
    throw new PdfStudioError('BAD_REQUEST', 'The request body is not valid JSON.')
  }
}

function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment)
  } catch {
    throw new PdfStudioError('BAD_REQUEST', 'The request URL contains invalid encoding.')
  }
}

function projectDto(project: Project): { project: Project; summary: ReturnType<typeof PdfStudioService.summary> } {
  return { project, summary: PdfStudioService.summary(project) }
}

function pageIdsFromBody(body: Record<string, unknown>): string[] | undefined {
  if (body.pageIds === undefined || body.pageIds === null) return undefined
  if (!Array.isArray(body.pageIds) || body.pageIds.some(pageId => typeof pageId !== 'string')) {
    throw new PdfStudioError('BAD_REQUEST', 'pageIds must be an array of page ids.')
  }
  return body.pageIds as string[]
}

function wantsAttach(value: string | null): boolean {
  return value === '1' || value === 'true'
}

/** Build the `/pdf-studio-api` request handler. */
export function createPdfStudioApi(
  service: PdfStudioService,
  logger?: RouteLogger,
): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  return async (request, response) => {
    try {
      const url = new URL(request.url ?? '/', 'http://pdf-studio.invalid')
      const rawPath = url.pathname.startsWith(API_PREFIX)
        ? url.pathname.slice(API_PREFIX.length) || '/'
        : url.pathname
      const segments = rawPath.split('/').filter(Boolean).map(decodeSegment)
      const method = request.method ?? 'GET'

      if (segments.length === 1 && segments[0] === 'health') {
        if (method !== 'GET') throw new PdfStudioError('BAD_REQUEST', 'Use GET for the health check.')
        sendJson(response, 200, { ok: true, service: 'pdf-studio', root: service.root, warnings: service.getWarnings() })
        return
      }

      if (segments.length === 1 && segments[0] === 'projects') {
        if (method === 'GET') {
          sendJson(response, 200, { projects: await service.list() })
          return
        }
        if (method === 'POST') {
          const body = await readJson(request)
          if (!isRecord(body)) throw new PdfStudioError('BAD_REQUEST', 'The request body must be an object.')
          const name = typeof body.name === 'string' && body.name.trim() !== '' ? body.name : 'Untitled PDF'
          const blankPage = body.blankPage !== false
          const project = await service.createProject(name, { blankPage })
          sendJson(response, 201, projectDto(project))
          return
        }
        throw new PdfStudioError('BAD_REQUEST', 'Use GET or POST for /projects.')
      }

      if (segments[0] !== 'projects' || segments.length < 2) {
        sendJson(response, 404, { error: { code: 'BAD_REQUEST', message: 'Unknown PDF Studio route.' } })
        return
      }

      const projectId = segments[1]!

      if (segments.length === 2) {
        if (method === 'GET') {
          const project = await service.getProject(projectId)
          sendJson(response, 200, projectDto(project))
          return
        }
        if (method === 'PUT') {
          const body = await readJson(request)
          if (!isRecord(body)) throw new PdfStudioError('BAD_REQUEST', 'The request body must be an object.')
          if (typeof body.revision !== 'number' || !Number.isInteger(body.revision)) {
            throw new PdfStudioError('BAD_REQUEST', 'A numeric revision is required to save a project.')
          }
          const project = await service.saveProject(projectId, body, body.revision)
          sendJson(response, 200, projectDto(project))
          return
        }
        if (method === 'DELETE') {
          await service.deleteProject(projectId)
          sendJson(response, 200, { ok: true })
          return
        }
        throw new PdfStudioError('BAD_REQUEST', 'Use GET, PUT, or DELETE for a project.')
      }

      if (segments.length === 3 && segments[2] === 'preview.pdf') {
        if (method !== 'GET') throw new PdfStudioError('BAD_REQUEST', 'Use GET for the preview.')
        const project = await service.getProject(projectId)
        const annotations = url.searchParams.get('annotations') !== '0'
        const bytes = await service.buildPreview(projectId, { annotations })
        response.writeHead(200, {
          ...NO_STORE,
          'content-type': 'application/pdf',
          'content-length': bytes.byteLength,
          'content-disposition': contentDisposition('inline', `${project.name}.pdf`),
        })
        response.end(Buffer.from(bytes))
        return
      }

      if (segments.length === 3 && segments[2] === 'export.pdf') {
        if (method !== 'GET') throw new PdfStudioError('BAD_REQUEST', 'Use GET for the export.')
        const revisionText = url.searchParams.get('revision')
        let expectedRevision: number | undefined
        if (revisionText !== null) {
          const parsed = Number(revisionText)
          if (!Number.isInteger(parsed) || parsed < 0) {
            throw new PdfStudioError('BAD_REQUEST', 'The revision query parameter must be a non-negative integer.')
          }
          expectedRevision = parsed
        }
        const result = await service.buildExport(projectId, expectedRevision === undefined ? {} : { expectedRevision })
        response.writeHead(200, {
          ...NO_STORE,
          'content-type': 'application/pdf',
          'content-length': result.bytes.byteLength,
          'content-disposition': contentDisposition('attachment', result.filename),
        })
        response.end(Buffer.from(result.bytes))
        return
      }

      if (segments.length === 3 && segments[2] === 'ocr') {
        if (method !== 'POST') throw new PdfStudioError('BAD_REQUEST', 'Use POST to run OCR.')
        const body = await readJson(request)
        if (!isRecord(body)) throw new PdfStudioError('BAD_REQUEST', 'The request body must be an object.')
        if (typeof body.language !== 'string' || body.language.trim() === '') {
          throw new PdfStudioError('BAD_REQUEST', 'Choose an OCR language.')
        }
        const result = await service.runOcr(projectId, {
          language: body.language,
          ...pageIdsFromBody(body) === undefined ? {} : { pageIds: pageIdsFromBody(body) },
        })
        sendJson(response, 200, { ...projectDto(result.project), pages: result.pages })
        return
      }

      if (segments.length === 4 && segments[2] === 'ocr' && segments[3] === 'clear') {
        if (method !== 'POST') throw new PdfStudioError('BAD_REQUEST', 'Use POST to clear the OCR text layer.')
        const body = await readJson(request)
        if (!isRecord(body)) throw new PdfStudioError('BAD_REQUEST', 'The request body must be an object.')
        const pageIds = pageIdsFromBody(body)
        const project = await service.clearOcr(projectId, pageIds ?? [])
        sendJson(response, 200, projectDto(project))
        return
      }

      if (segments.length === 4 && segments[2] === 'redactions' && segments[3] === 'apply') {
        if (method !== 'POST') throw new PdfStudioError('BAD_REQUEST', 'Use POST to apply redactions.')
        const body = await readJson(request)
        if (!isRecord(body)) throw new PdfStudioError('BAD_REQUEST', 'The request body must be an object.')
        const result = await service.applyRedactions(projectId, pageIdsFromBody(body) ?? [])
        sendJson(response, 200, { ...projectDto(result.project), pages: result.pages, applied: result.pages.length })
        return
      }

      if (segments.length === 4 && segments[2] === 'form' && segments[3] === 'refresh') {
        if (method !== 'POST') throw new PdfStudioError('BAD_REQUEST', 'Use POST to refresh form fields.')
        const project = await service.refreshFormFields(projectId)
        sendJson(response, 200, projectDto(project))
        return
      }

      if (segments.length === 3 && segments[2] === 'sources') {
        if (method !== 'POST') throw new PdfStudioError('BAD_REQUEST', 'Use POST to upload a source.')
        const bytes = await readBody(request, MAX_PDF_BYTES)
        const name = url.searchParams.get('name') ?? 'upload'
        const attached = wantsAttach(url.searchParams.get('attach'))
        const imported = await service.importSource(projectId, bytes, name, attached)
        if (imported.project !== undefined) {
          sendJson(response, 201, {
            ...projectDto(imported.project),
            source: imported.source,
            pages: imported.pages,
            ...imported.form === undefined ? {} : { form: imported.form },
          })
        } else {
          sendJson(response, 201, {
            source: imported.source,
            pages: imported.pages,
            ...imported.form === undefined ? {} : { form: imported.form },
          })
        }
        return
      }

      if (segments.length === 4 && segments[2] === 'sources') {
        if (method !== 'GET') throw new PdfStudioError('BAD_REQUEST', 'Use GET to read a source.')
        const { source, bytes, contentType } = await service.readSource(projectId, segments[3]!)
        response.writeHead(200, {
          ...NO_STORE,
          'content-type': contentType,
          'content-length': bytes.byteLength,
          'content-disposition': contentDisposition('inline', source.name),
        })
        response.end(Buffer.from(bytes))
        return
      }

      sendJson(response, 404, { error: { code: 'BAD_REQUEST', message: 'Unknown PDF Studio route.' } })
    } catch (error) {
      logger?.warn?.('PDF Studio request failed', error)
      if (!response.headersSent) sendError(response, error)
      else response.destroy()
    }
  }
}
