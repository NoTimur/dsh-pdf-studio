/**
 * Local OCR through Tesseract.js. Language models and the LSTM core are bundled under assets/ocr,
 * so recognition never needs network access at runtime. One worker per language is kept warm and
 * reused across pages; idle workers are terminated after a timeout.
 */
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { createWorker, type Worker } from 'tesseract.js'
import { PdfStudioError, errorMessage } from '../shared/errors'
import type { OcrWord } from '../shared/types'
import { PACKAGE_ROOT } from './pdf'

const OCR_ROOT = join(PACKAGE_ROOT, 'assets', 'ocr')

export const OCR_LANGUAGE_IDS = ['eng', 'rus'] as const
export type OcrLanguageId = (typeof OCR_LANGUAGE_IDS)[number]

/** Validate a language code such as `eng` or `eng+rus`. */
export function parseOcrLanguage(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new PdfStudioError('BAD_REQUEST', `Choose an OCR language: ${OCR_LANGUAGE_IDS.join(', ')}.`)
  }
  const parts = value.split('+').map(part => part.trim()).filter(Boolean)
  if (
    parts.length === 0
    || parts.length > 3
    || new Set(parts).size !== parts.length
    || parts.some(part => !(OCR_LANGUAGE_IDS as readonly string[]).includes(part))
  ) {
    throw new PdfStudioError('BAD_REQUEST', `OCR language must be one of ${OCR_LANGUAGE_IDS.join(', ')}, optionally joined with +.`)
  }
  return parts.join('+')
}

interface Slot {
  worker: Promise<Worker>
  queue: Promise<unknown>
  pending: number
  timer?: ReturnType<typeof setTimeout>
}

const slots = new Map<string, Slot>()

function idleTimeoutMs(): number {
  const configured = Number(process.env.DSH_PDF_STUDIO_OCR_IDLE_MS)
  return Number.isFinite(configured) && configured > 0 ? configured : 90_000
}

async function spawnWorker(language: string, cachePath: string): Promise<Worker> {
  await mkdir(cachePath, { recursive: true })
  return createWorker(language, 1, {
    langPath: OCR_ROOT,
    corePath: OCR_ROOT,
    cachePath,
    gzip: true,
    logger: () => undefined,
    errorHandler: () => undefined,
  })
}

async function disposeSlot(key: string, slot: Slot): Promise<void> {
  if (slots.get(key) !== slot || slot.pending > 0) return
  slots.delete(key)
  try {
    const worker = await slot.worker
    await worker.terminate()
  } catch {
    // A worker that never started has nothing to terminate.
  }
}

/** Run one job on the warm worker of this language, serializing concurrent jobs. */
export async function withOcrWorker<T>(language: string, cachePath: string, run: (worker: Worker) => Promise<T>): Promise<T> {
  const key = `${language}\u0000${cachePath}`
  let slot = slots.get(key)
  if (slot === undefined) {
    slot = { worker: spawnWorker(language, cachePath), queue: Promise.resolve(), pending: 0 }
    slots.set(key, slot)
  }
  if (slot.timer !== undefined) {
    clearTimeout(slot.timer)
    slot.timer = undefined
  }
  slot.pending += 1
  const current = slot
  const task = current.queue.then(async () => {
    let worker: Worker
    try {
      worker = await current.worker
    } catch (error) {
      if (slots.get(key) === current) slots.delete(key)
      throw new PdfStudioError('EXPORT_FAILED', `Could not start the OCR engine: ${errorMessage(error)}`)
    }
    return run(worker)
  })
  current.queue = task.then(() => undefined, () => undefined)
  try {
    return await task
  } finally {
    current.pending -= 1
    if (current.pending === 0 && slots.get(key) === current) {
      current.timer = setTimeout(() => { void disposeSlot(key, current) }, idleTimeoutMs())
      current.timer.unref?.()
    }
  }
}

/** Terminate all warm OCR workers. Used by tests and shutdown. */
export async function shutdownOcrWorkers(): Promise<void> {
  const entries = [...slots.entries()]
  slots.clear()
  for (const [, slot] of entries) {
    if (slot.timer !== undefined) clearTimeout(slot.timer)
    try {
      const worker = await slot.worker
      await worker.terminate()
    } catch {
      // Nothing to clean up.
    }
  }
}

interface OcrBBox {
  x0: number
  y0: number
  x1: number
  y1: number
}

interface OcrWordResult {
  text: string
  confidence: number
  bbox?: OcrBBox
}

interface OcrLineResult {
  words?: OcrWordResult[]
}

interface OcrParagraphResult {
  lines?: OcrLineResult[]
}

interface OcrBlockResult {
  paragraphs?: OcrParagraphResult[]
}

/**
 * Recognize the words of a rasterized page and return them in displayed page points.
 * `scale` is raster pixels per point (DPI / 72).
 */
export async function recognizePage(png: Uint8Array, language: string, cachePath: string, scale: number): Promise<OcrWord[]> {
  return withOcrWorker(language, cachePath, async (worker) => {
    let result: Awaited<ReturnType<Worker['recognize']>>
    try {
      result = await worker.recognize(Buffer.from(png), {}, { blocks: true })
    } catch (error) {
      throw new PdfStudioError('EXPORT_FAILED', `OCR failed: ${errorMessage(error)}`)
    }
    const blocks = (result.data as unknown as { blocks?: OcrBlockResult[] }).blocks ?? []
    const words: OcrWord[] = []
    let lineIndex = 0
    for (const block of blocks) {
      for (const paragraph of block.paragraphs ?? []) {
        for (const line of paragraph.lines ?? []) {
          const currentLine = lineIndex
          lineIndex += 1
          for (const word of line.words ?? []) {
            const text = word.text.trim()
            if (text === '' || word.bbox === undefined) continue
            const { x0, y0, x1, y1 } = word.bbox
            if (![x0, y0, x1, y1].every(Number.isFinite)) continue
            words.push({
              text,
              x: x0 / scale,
              y: y0 / scale,
              width: Math.max(0, (x1 - x0) / scale),
              height: Math.max(0, (y1 - y0) / scale),
              confidence: Math.max(0, Math.min(100, Number(word.confidence) || 0)),
              line: currentLine,
            })
          }
        }
      }
    }
    return words
  })
}
