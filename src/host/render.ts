/**
 * Node-side page rasterization used by OCR and redaction.
 * PDF.js draws into a canvas from @napi-rs/canvas; no browser or external binary is involved.
 */
import { ImageData as CanvasImageData, Path2D as CanvasPath2D, createCanvas, loadImage } from '@napi-rs/canvas'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PACKAGE_ROOT } from './pdf'
import type { PageRotation } from '../shared/types'

// PDF.js expects the Path2D and ImageData globals that match the canvas implementation it draws into.
const canvasGlobals = globalThis as { Path2D?: unknown; ImageData?: unknown }
if (canvasGlobals.Path2D === undefined) canvasGlobals.Path2D = CanvasPath2D
if (canvasGlobals.ImageData === undefined) canvasGlobals.ImageData = CanvasImageData

const STANDARD_FONTS = `${join(PACKAGE_ROOT, 'assets', 'pdfjs', 'standard_fonts')}/`

// The bundled Host has no pdfjs-dist package beside it; point the fake worker at our committed copy.
GlobalWorkerOptions.workerSrc = pathToFileURL(join(PACKAGE_ROOT, 'assets', 'pdfjs', 'pdf.worker.min.mjs')).href

export interface RasterizedPage {
  png: Uint8Array
  width: number
  height: number
  /** Raster pixels per displayed point. */
  scale: number
}

export interface RasterOptions {
  background?: string
  /** Displayed rotation of the project page; defaults to the PDF page's own rotation. */
  rotation?: PageRotation
}

/** Render one page of a PDF as it is displayed (rotation and crop box applied). */
export async function rasterizePdfPage(bytes: Uint8Array, pageIndex: number, dpi: number, options: RasterOptions = {}): Promise<RasterizedPage> {
  const background = options.background ?? '#ffffff'
  const loadingTask = getDocument({
    data: new Uint8Array(bytes),
    useSystemFonts: true,
    isEvalSupported: false,
    disableFontFace: true,
    standardFontDataUrl: STANDARD_FONTS,
  })
  const document = await loadingTask.promise
  try {
    if (pageIndex < 0 || pageIndex >= document.numPages) {
      throw new Error(`Page ${pageIndex + 1} is outside this document.`)
    }
    const page = await document.getPage(pageIndex + 1)
    const scale = dpi / 72
    const viewport = options.rotation === undefined
      ? page.getViewport({ scale })
      : page.getViewport({ scale, rotation: options.rotation })
    const width = Math.max(1, Math.ceil(viewport.width))
    const height = Math.max(1, Math.ceil(viewport.height))
    const canvas = createCanvas(width, height)
    const context = canvas.getContext('2d')
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
    await page.render({
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
      canvas: canvas as unknown as HTMLCanvasElement,
    }).promise
    return { png: await canvas.encode('png'), width, height, scale }
  } finally {
    await document.destroy()
  }
}

/** Render a full-bleed image source across a page of the given displayed size. */
export async function rasterizeImagePage(bytes: Uint8Array, pageWidth: number, pageHeight: number, dpi: number, options: RasterOptions = {}): Promise<RasterizedPage> {
  const background = options.background ?? '#ffffff'
  const rotation = options.rotation ?? 0
  const scale = dpi / 72
  const swapped = rotation === 90 || rotation === 270
  const width = Math.max(1, Math.ceil((swapped ? pageHeight : pageWidth) * scale))
  const height = Math.max(1, Math.ceil((swapped ? pageWidth : pageHeight) * scale))
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  context.fillStyle = background
  context.fillRect(0, 0, width, height)
  const image = await loadImage(bytes)
  const drawWidth = pageWidth * scale
  const drawHeight = pageHeight * scale
  context.save()
  switch (rotation) {
    case 90:
      context.translate(width, 0)
      context.rotate(Math.PI / 2)
      break
    case 180:
      context.translate(width, height)
      context.rotate(Math.PI)
      break
    case 270:
      context.translate(0, height)
      context.rotate(-Math.PI / 2)
      break
    default:
      break
  }
  context.drawImage(image, 0, 0, drawWidth, drawHeight)
  context.restore()
  return { png: await canvas.encode('png'), width, height, scale }
}

/** Render a blank white page, used when redaction is applied to a blank page. */
export async function rasterizeBlankPage(pageWidth: number, pageHeight: number, dpi: number, background = '#ffffff'): Promise<RasterizedPage> {
  const scale = dpi / 72
  const width = Math.max(1, Math.ceil(pageWidth * scale))
  const height = Math.max(1, Math.ceil(pageHeight * scale))
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  context.fillStyle = background
  context.fillRect(0, 0, width, height)
  return { png: await canvas.encode('png'), width, height, scale }
}

export interface RasterPaintBox {
  x: number
  y: number
  width: number
  height: number
  color: string
}

/** Draw solid redaction boxes onto an already rasterized page (coordinates in displayed points). */
export async function paintRasterBoxes(png: Uint8Array, width: number, height: number, scale: number, boxes: readonly RasterPaintBox[]): Promise<Uint8Array> {
  if (boxes.length === 0) return png
  const canvas = createCanvas(width, height)
  const context = canvas.getContext('2d')
  const image = await loadImage(png)
  context.drawImage(image, 0, 0, width, height)
  for (const box of boxes) {
    context.fillStyle = box.color
    context.fillRect(
      Math.floor(box.x * scale),
      Math.floor(box.y * scale),
      Math.ceil(box.width * scale),
      Math.ceil(box.height * scale),
    )
  }
  return canvas.encode('png')
}
