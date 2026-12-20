/** PDF.js loading and page rendering helpers for the PDF Studio preview. */
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import type { PDFDocumentLoadingTask, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import { ASSET_BASE } from './api'

GlobalWorkerOptions.workerSrc = `${ASSET_BASE}/pdf.worker.min.mjs`

/** Start loading a PDF document from bytes. Callers own the task and must destroy it when done. */
export function createLoadingTask(bytes: Uint8Array): PDFDocumentLoadingTask {
  return getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: `${ASSET_BASE}/cmaps/`,
    cMapPacked: true,
    standardFontDataUrl: `${ASSET_BASE}/standard_fonts/`,
    wasmUrl: `${ASSET_BASE}/wasm/`,
    isEvalSupported: false,
    useSystemFonts: true,
  })
}

export interface PageRender {
  task: RenderTask
  cssWidth: number
  cssHeight: number
  baseWidth: number
  baseHeight: number
}

/**
 * Render one PDF page into a canvas at a target CSS width. The canvas backing store is
 * multiplied by the device pixel ratio (capped at 2) for sharp output on HiDPI displays.
 */
export function renderPageToCanvas(page: PDFPageProxy, canvas: HTMLCanvasElement, cssWidth: number): PageRender {
  const baseViewport = page.getViewport({ scale: 1 })
  const scale = Math.max(0.01, cssWidth / baseViewport.width)
  const viewport = page.getViewport({ scale })
  const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1))
  canvas.width = Math.max(1, Math.floor(viewport.width * ratio))
  canvas.height = Math.max(1, Math.floor(viewport.height * ratio))
  canvas.style.width = `${viewport.width}px`
  canvas.style.height = `${viewport.height}px`
  const context = canvas.getContext('2d', { alpha: false })
  if (context === null) throw new Error('The 2D canvas context is unavailable.')
  context.save()
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.restore()
  const task = page.render({
    canvas,
    canvasContext: context,
    viewport,
    transform: ratio === 1 ? undefined : [ratio, 0, 0, ratio, 0, 0],
  })
  return {
    task,
    cssWidth: viewport.width,
    cssHeight: viewport.height,
    baseWidth: baseViewport.width,
    baseHeight: baseViewport.height,
  }
}

export type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
