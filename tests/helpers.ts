/** Shared fixtures for PDF Studio tests: temporary storage, sample PDFs, and a tiny valid PNG. */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'

export async function withTempDir<T>(prefix: string, run: (directory: string) => Promise<T>): Promise<T> {
  const directory = await mkdtemp(join(tmpdir(), `${prefix}-`))
  try {
    return await run(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

/** A small, valid PNG (1×1, RGBA) used as an image annotation source. */
export const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/lK3Q6wAAAABJRU5ErkJggg==',
  'base64',
)

export async function makeSamplePdf(options: {
  pages?: Array<{
    width: number
    height: number
    text?: string
    rotation?: number
    cropBox?: { x: number; y: number; width: number; height: number }
  }>
} = {}): Promise<Uint8Array> {
  const pages = options.pages ?? [
    { width: 400, height: 600, text: 'Base page one' },
    { width: 600, height: 400, text: 'Base page two', rotation: 90 },
  ]
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  for (const specification of pages) {
    const page = document.addPage([specification.width, specification.height])
    if (specification.rotation !== undefined) page.setRotation(degrees(specification.rotation))
    if (specification.cropBox !== undefined) {
      page.setCropBox(specification.cropBox.x, specification.cropBox.y, specification.cropBox.width, specification.cropBox.height)
    }
    page.drawText(specification.text ?? 'Sample', {
      x: 30,
      y: specification.height - 60,
      size: 18,
      font,
      color: rgb(0.1, 0.1, 0.1),
    })
  }
  return document.save()
}

/** Extract text from a PDF with PDF.js (works in Node for text content without a canvas). */
export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false })
  const document = await task.promise
  const pages: string[] = []
  for (let index = 1; index <= document.numPages; index += 1) {
    const page = await document.getPage(index)
    const content = await page.getTextContent()
    pages.push(content.items.map(item => 'str' in item ? item.str : '').join(''))
  }
  await document.destroy()
  return pages.join('\n')
}

export async function loadPdf(bytes: Uint8Array): Promise<PDFDocument> {
  return PDFDocument.load(bytes, { updateMetadata: false })
}
