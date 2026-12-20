/** Public static assets for the browser editor: PDF.js worker, cMaps, standard fonts, and Noto Sans. */
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import { PACKAGE_ROOT } from './pdf'

export const ASSET_PREFIX = '/pdf-studio-assets'

const ASSETS_ROOT = resolve(PACKAGE_ROOT, 'assets')
const PDFJS_ROOT = join(ASSETS_ROOT, 'pdfjs')
const FONTS_ROOT = join(ASSETS_ROOT, 'fonts')

const MIME: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.pfb': 'application/octet-stream',
  '.bcmap': 'application/octet-stream',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
}

function decodeSegments(path: string): string[] | undefined {
  try {
    return path.split('/').filter(Boolean).map(segment => decodeURIComponent(segment))
  } catch {
    return undefined
  }
}

function isInside(root: string, candidate: string): boolean {
  const rel = relative(root, candidate)
  return rel !== '' && !rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel)
}

/** Create the unauthenticated static asset route handler. It serves only files under assets/. */
export function createPdfStudioAssetHandler(): (request: IncomingMessage, response: ServerResponse) => Promise<void> {
  return async (request, response) => {
    const method = request.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { allow: 'GET, HEAD', 'cache-control': 'no-store' })
      response.end()
      return
    }
    const url = new URL(request.url ?? '/', 'http://pdf-studio.invalid')
    const path = url.pathname.startsWith(ASSET_PREFIX)
      ? url.pathname.slice(ASSET_PREFIX.length) || '/'
      : url.pathname
    const segments = decodeSegments(path)
    if (segments === undefined || segments.length === 0) {
      response.writeHead(404, { 'cache-control': 'no-store' })
      response.end()
      return
    }
    const fonts = segments[0] === 'fonts'
    const root = fonts ? FONTS_ROOT : PDFJS_ROOT
    const relativePath = normalize((fonts ? segments.slice(1) : segments).join('/'))
    const filePath = resolve(root, relativePath)
    if (relativePath.startsWith('..') || !isInside(root, filePath)) {
      response.writeHead(404, { 'cache-control': 'no-store' })
      response.end()
      return
    }
    let info
    try {
      info = await stat(filePath)
    } catch {
      response.writeHead(404, { 'cache-control': 'no-store' })
      response.end()
      return
    }
    if (!info.isFile()) {
      response.writeHead(404, { 'cache-control': 'no-store' })
      response.end()
      return
    }
    const type = MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream'
    response.writeHead(200, {
      'content-type': type,
      'content-length': info.size,
      'cache-control': 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    })
    if (method === 'HEAD') {
      response.end()
      return
    }
    const stream = createReadStream(filePath)
    stream.on('error', () => { response.destroy() })
    stream.pipe(response)
  }
}
