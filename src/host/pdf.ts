/** PDF inspection and authoritative rendering for PDF Studio (Host side). */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import fontkit from '@pdf-lib/fontkit'
import {
  PDFName,
  PDFString,
  PDFDocument,
  LineCapStyle,
  concatTransformationMatrix,
  degrees,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { PdfStudioError, errorMessage } from '../shared/errors'
import { pageDisplaySize, normalizeRotation } from '../shared/model'
import { fillAndFlattenSource } from './forms'
import type {
  Annotation,
  FontFamily,
  ImageAnnotation,
  ImageDimensions,
  InkAnnotation,
  NoteAnnotation,
  OcrWord,
  PageInfo,
  PageRotation,
  Project,
  RectAnnotation,
  RedactAnnotation,
  SourceInfo,
  StrikeAnnotation,
  TextAnnotation,
  UnderlineAnnotation,
} from '../shared/types'

type FontStyleKey = 'regular' | 'bold' | 'italic' | 'boldItalic'
export type FontKey = `${FontFamily}:${FontStyleKey}`

const FONT_FILES: Record<FontKey, string> = {
  'sans:regular': 'NotoSans-Regular.ttf',
  'sans:bold': 'NotoSans-Bold.ttf',
  'sans:italic': 'NotoSans-Italic.ttf',
  'sans:boldItalic': 'NotoSans-BoldItalic.ttf',
  'serif:regular': 'NotoSerif-Regular.ttf',
  'serif:bold': 'NotoSerif-Bold.ttf',
  'serif:italic': 'NotoSerif-Italic.ttf',
  'serif:boldItalic': 'NotoSerif-BoldItalic.ttf',
  'classic:regular': 'LiberationSerif-Regular.ttf',
  'classic:bold': 'LiberationSerif-Bold.ttf',
  'classic:italic': 'LiberationSerif-Italic.ttf',
  'classic:boldItalic': 'LiberationSerif-BoldItalic.ttf',
  'mono:regular': 'LiberationMono-Regular.ttf',
  'mono:bold': 'LiberationMono-Bold.ttf',
  'mono:italic': 'LiberationMono-Italic.ttf',
  'mono:boldItalic': 'LiberationMono-BoldItalic.ttf',
  'condensed:regular': 'LiberationSansNarrow-Regular.ttf',
  'condensed:bold': 'LiberationSansNarrow-Bold.ttf',
  'condensed:italic': 'LiberationSansNarrow-Italic.ttf',
  'condensed:boldItalic': 'LiberationSansNarrow-BoldItalic.ttf',
}

const FONT_CACHE = new Map<FontKey, Uint8Array>()

function packageRoot(): string {
  let directory = dirname(fileURLToPath(import.meta.url))
  for (let depth = 0; depth < 6; depth += 1) {
    if (existsSync(join(directory, 'assets', 'fonts', 'NotoSans-Regular.ttf'))) return directory
    const parent = resolve(directory, '..')
    if (parent === directory) break
    directory = parent
  }
  throw new PdfStudioError('INTERNAL', 'PDF Studio could not locate its bundled fonts.')
}

export const PACKAGE_ROOT = packageRoot()

async function fontBytes(key: FontKey): Promise<Uint8Array> {
  const cached = FONT_CACHE.get(key)
  if (cached !== undefined) return cached
  const bytes = await readFile(join(PACKAGE_ROOT, 'assets', 'fonts', FONT_FILES[key]))
  FONT_CACHE.set(key, bytes)
  return bytes
}

export interface PdfPageGeometry {
  width: number
  height: number
  rotation: PageRotation
  cropX: number
  cropY: number
}

export interface PdfInspection {
  pageCount: number
  pages: PdfPageGeometry[]
}

function startsWithPdfHeader(bytes: Uint8Array): boolean {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, Math.min(bytes.length, 1024)))
  return head.includes('%PDF-')
}

function readU16(bytes: Uint8Array, offset: number): number {
  return (bytes[offset]! << 8) | bytes[offset + 1]!
}

function readU32(bytes: Uint8Array, offset: number): number {
  return ((bytes[offset]! << 24) | (bytes[offset + 1]! << 16) | (bytes[offset + 2]! << 8) | bytes[offset + 3]!) >>> 0
}

function pngDimensions(bytes: Uint8Array): ImageDimensions | undefined {
  const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  if (bytes.length < 24 || signature.some((byte, index) => bytes[index] !== byte)) return undefined
  const width = readU32(bytes, 16)
  const height = readU32(bytes, 20)
  return width > 0 && height > 0 && width <= 100000 && height <= 100000 ? { width, height } : undefined
}

function jpegDimensions(bytes: Uint8Array): ImageDimensions | undefined {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return undefined
  let offset = 2
  while (offset + 9 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    let marker = bytes[offset + 1]!
    while (marker === 0xff && offset + 2 < bytes.length) {
      offset += 1
      marker = bytes[offset + 1]!
    }
    offset += 2
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) break
    const length = readU16(bytes, offset)
    if (length < 2) break
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isSof) {
      if (offset + 7 > bytes.length) break
      const height = readU16(bytes, offset + 3)
      const width = readU16(bytes, offset + 5)
      return width > 0 && height > 0 && width <= 100000 && height <= 100000 ? { width, height } : undefined
    }
    offset += length
  }
  return undefined
}

export function imageMetadata(bytes: Uint8Array): { dimensions: ImageDimensions; mime: 'image/png' | 'image/jpeg' } {
  const png = pngDimensions(bytes)
  if (png !== undefined) return { dimensions: png, mime: 'image/png' }
  const jpeg = jpegDimensions(bytes)
  if (jpeg !== undefined) return { dimensions: jpeg, mime: 'image/jpeg' }
  throw new PdfStudioError('UNSUPPORTED_MEDIA', 'Only PDF, PNG, and JPEG files are supported.')
}

/** Identify an upload by its bytes, not by its file extension. */
export function detectUploadKind(bytes: Uint8Array): 'pdf' | 'image' {
  if (startsWithPdfHeader(bytes)) return 'pdf'
  if (pngDimensions(bytes) !== undefined || jpegDimensions(bytes) !== undefined) return 'image'
  throw new PdfStudioError('UNSUPPORTED_MEDIA', 'Only PDF, PNG, and JPEG files are supported.')
}

/** Parse a PDF upload and return its page geometry. */
export async function inspectPdf(bytes: Uint8Array): Promise<PdfInspection> {
  if (!startsWithPdfHeader(bytes)) throw new PdfStudioError('INVALID_PDF', 'This file is not a PDF.')
  let document: PDFDocument
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (error) {
    const message = errorMessage(error)
    if (/encrypt/i.test(message)) {
      throw new PdfStudioError('ENCRYPTED_PDF', 'Encrypted PDFs are not supported. Remove the password, then import the file again.')
    }
    throw new PdfStudioError('INVALID_PDF', `This PDF could not be opened: ${message}`)
  }
  try {
    const pages: PdfPageGeometry[] = document.getPages().map(page => {
      const media = page.getMediaBox()
      const crop = page.getCropBox()
      // A viewer shows the CropBox (clipped to the MediaBox); match that visible region.
      const x0 = Math.max(media.x, crop.x)
      const y0 = Math.max(media.y, crop.y)
      const x1 = Math.min(media.x + media.width, crop.x + crop.width)
      const y1 = Math.min(media.y + media.height, crop.y + crop.height)
      const intersects = x1 > x0 && y1 > y0
      return {
        width: intersects ? x1 - x0 : crop.width,
        height: intersects ? y1 - y0 : crop.height,
        rotation: normalizeRotation(page.getRotation().angle),
        cropX: intersects ? x0 : crop.x,
        cropY: intersects ? y0 : crop.y,
      }
    })
    return { pageCount: pages.length, pages }
  } catch (error) {
    throw new PdfStudioError('INVALID_PDF', `This PDF could not be read: ${errorMessage(error)}`)
  }
}

function parseColor(hex: string): ReturnType<typeof rgb> {
  const clean = hex.replace('#', '')
  return rgb(
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  )
}

/** Map annotation-local page coordinates (displayed orientation, y up) into unrotated PDF user space. */
export function pageAnnotationTransform(page: PageInfo): [number, number, number, number, number, number] {
  const x = page.cropX ?? 0
  const y = page.cropY ?? 0
  switch (page.rotation) {
    case 90:
      return [0, 1, -1, 0, x + page.width, y]
    case 180:
      return [-1, 0, 0, -1, x + page.width, y + page.height]
    case 270:
      return [0, -1, 1, 0, x, y + page.height]
    default:
      return [1, 0, 0, 1, x, y]
  }
}

function fontKey(annotation: TextAnnotation): FontKey {
  const style: FontStyleKey = annotation.bold === true && annotation.italic === true
    ? 'boldItalic'
    : annotation.bold === true
      ? 'bold'
      : annotation.italic === true
        ? 'italic'
        : 'regular'
  return `${annotation.fontFamily ?? 'sans'}:${style}`
}

interface EmbeddedFont {
  font: PDFFont
  supported: Set<number>
}

function sanitizeForFont(text: string, supported: Set<number>): string {
  let output = ''
  for (const character of text) {
    if (character === '\n' || character === '\r') {
      output += character
    } else if (character === '\t') {
      output += '    '
    } else {
      output += supported.has(character.codePointAt(0)!) ? character : '?'
    }
  }
  return output
}

function wrapLine(line: string, font: PDFFont, size: number, maxWidth: number): string[] {
  if (line === '') return ['']
  const lines: string[] = []
  const words = line.split(/\s+/).filter(Boolean)
  let current = ''
  const pushWord = (word: string): void => {
    const candidate = current === '' ? word : `${current} ${word}`
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate
      return
    }
    if (current !== '') lines.push(current)
    if (font.widthOfTextAtSize(word, size) <= maxWidth) {
      current = word
      return
    }
    let fragment = ''
    for (const character of word) {
      const next = fragment + character
      if (fragment !== '' && font.widthOfTextAtSize(next, size) > maxWidth) {
        lines.push(fragment)
        fragment = character
      } else {
        fragment = next
      }
    }
    current = fragment
  }
  for (const word of words) pushWord(word)
  lines.push(current)
  return lines
}

function drawTextAnnotation(
  page: PDFPage,
  annotation: TextAnnotation,
  displayHeight: number,
  embedded: EmbeddedFont,
): void {
  const color = parseColor(annotation.color)
  const opacity = annotation.opacity ?? 1
  const lineHeight = annotation.fontSize * 1.35
  const top = displayHeight - annotation.y
  if (annotation.background !== undefined) {
    page.drawRectangle({
      x: annotation.x,
      y: displayHeight - annotation.y - annotation.height,
      width: annotation.width,
      height: annotation.height,
      color: parseColor(annotation.background),
      opacity: annotation.opacity ?? 1,
    })
  }
  let lineIndex = 0
  const text = sanitizeForFont(annotation.text, embedded.supported)
  for (const paragraph of text.split('\n')) {
    for (const line of wrapLine(paragraph, embedded.font, annotation.fontSize, annotation.width)) {
      const width = embedded.font.widthOfTextAtSize(line, annotation.fontSize)
      const alignOffset = annotation.align === 'center'
        ? (annotation.width - width) / 2
        : annotation.align === 'right'
          ? annotation.width - width
          : 0
      const baseline = top - lineIndex * lineHeight - annotation.fontSize * 1.06
      if (line !== '') {
        page.drawText(line, {
          x: annotation.x + alignOffset,
          // Noto Sans' CSS line box puts the first baseline about 1.06em below the top.
          y: baseline,
          size: annotation.fontSize,
          font: embedded.font,
          color,
          opacity,
        })
        if (annotation.underline === true || annotation.strikethrough === true) {
          const thickness = Math.max(0.6, annotation.fontSize * 0.06)
          const startX = annotation.x + alignOffset
          const endX = startX + width
          if (annotation.underline === true) {
            const underlineY = baseline - annotation.fontSize * 0.12
            page.drawLine({ start: { x: startX, y: underlineY }, end: { x: endX, y: underlineY }, thickness, color, opacity })
          }
          if (annotation.strikethrough === true) {
            const strikeY = baseline + annotation.fontSize * 0.32
            page.drawLine({ start: { x: startX, y: strikeY }, end: { x: endX, y: strikeY }, thickness, color, opacity })
          }
        }
      }
      lineIndex += 1
    }
  }
}

function drawRectAnnotation(page: PDFPage, annotation: RectAnnotation, displayHeight: number): void {
  const hasFill = annotation.fillColor !== undefined && annotation.fillColor !== null
  if (!hasFill && annotation.strokeWidth <= 0) return
  page.drawRectangle({
    x: annotation.x,
    y: displayHeight - annotation.y - annotation.height,
    width: annotation.width,
    height: annotation.height,
    ...hasFill ? { color: parseColor(annotation.fillColor!) } : {},
    ...annotation.strokeWidth > 0
      ? { borderColor: parseColor(annotation.strokeColor), borderWidth: annotation.strokeWidth }
      : {},
    opacity: annotation.opacity ?? 1,
  })
}

function drawInkAnnotation(page: PDFPage, annotation: InkAnnotation, displayHeight: number): void {
  const color = parseColor(annotation.color)
  for (let index = 1; index < annotation.points.length; index += 1) {
    const [startX, startY] = annotation.points[index - 1]!
    const [endX, endY] = annotation.points[index]!
    page.drawLine({
      start: { x: startX, y: displayHeight - startY },
      end: { x: endX, y: displayHeight - endY },
      thickness: annotation.strokeWidth,
      color,
      opacity: annotation.opacity ?? 1,
      lineCap: LineCapStyle.Round,
    })
  }
}

function colorComponents(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  return [
    Number.parseInt(clean.slice(0, 2), 16) / 255,
    Number.parseInt(clean.slice(2, 4), 16) / 255,
    Number.parseInt(clean.slice(4, 6), 16) / 255,
  ]
}

/** Convert a displayed rectangle into the unrotated PDF user-space rectangle of its page. */
function displayRectToPdfRect(pageInfo: PageInfo, x: number, y: number, width: number, height: number): [number, number, number, number] {
  const displayHeight = pageDisplaySize(pageInfo).height
  const [a, b, c, d, e, f] = pageAnnotationTransform(pageInfo)
  const corners: Array<[number, number]> = [
    [x, displayHeight - y],
    [x + width, displayHeight - y],
    [x, displayHeight - y - height],
    [x + width, displayHeight - y - height],
  ]
  const xs = corners.map(([lx, ly]) => a * lx + c * ly + e)
  const ys = corners.map(([lx, ly]) => b * lx + d * ly + f)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}

/** Export a sticky note as a real PDF /Text annotation so viewers show their own note icon. */
function addNoteAnnotation(page: PDFPage, annotation: NoteAnnotation, pageInfo: PageInfo, document: PDFDocument): void {
  const rect = displayRectToPdfRect(pageInfo, annotation.x, annotation.y, annotation.width, annotation.height)
  const note = document.context.obj({
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Text'),
    Rect: rect,
    Contents: PDFString.of(annotation.text),
    T: PDFString.of('PDF Studio'),
    Subj: PDFString.of('Sticky note'),
    Name: PDFName.of('Comment'),
    C: colorComponents(annotation.color),
    Open: false,
    F: 4,
  })
  const reference = document.context.register(note)
  const annots = page.node.Annots()
  if (annots !== undefined) annots.push(reference)
  else page.node.set(PDFName.of('Annots'), document.context.obj([reference]))
}

function drawRuleAnnotation(page: PDFPage, annotation: StrikeAnnotation | UnderlineAnnotation, displayHeight: number): void {
  const y = annotation.type === 'strike'
    ? annotation.y + annotation.height / 2
    : annotation.y + annotation.height
  page.drawLine({
    start: { x: annotation.x, y: displayHeight - y },
    end: { x: annotation.x + annotation.width, y: displayHeight - y },
    thickness: annotation.strokeWidth,
    color: parseColor(annotation.color),
    opacity: annotation.opacity ?? 1,
    lineCap: LineCapStyle.Round,
  })
}

function drawRedactAnnotation(page: PDFPage, annotation: RedactAnnotation, displayHeight: number): void {
  page.drawRectangle({
    x: annotation.x,
    y: displayHeight - annotation.y - annotation.height,
    width: annotation.width,
    height: annotation.height,
    color: parseColor(annotation.fillColor),
  })
}

async function embeddedFont(document: PDFDocument, fonts: Map<FontKey, EmbeddedFont>, key: FontKey): Promise<EmbeddedFont> {
  const cached = fonts.get(key)
  if (cached !== undefined) return cached
  const font = await document.embedFont(await fontBytes(key), { subset: true })
  const embedded = { font, supported: new Set(font.getCharacterSet()) }
  fonts.set(key, embedded)
  return embedded
}

interface OcrLineBox {
  text: string
  x: number
  y: number
  width: number
  height: number
}

/** Rebuild OCR lines from word boxes so Edit text can target a whole line, not single words. */
function groupOcrLines(words: readonly OcrWord[]): OcrLineBox[] {
  const buckets = new Map<string, OcrWord[]>()
  for (const word of words) {
    const key = word.line !== undefined
      ? `line:${word.line}`
      : `y:${Math.round((word.y + word.height / 2) / 6)}`
    const bucket = buckets.get(key)
    if (bucket === undefined) buckets.set(key, [word])
    else bucket.push(word)
  }
  return [...buckets.values()].map(lineWords => {
    const sorted = lineWords.slice().sort((a, b) => a.x - b.x)
    const x = Math.min(...sorted.map(word => word.x))
    const y = Math.min(...sorted.map(word => word.y))
    const right = Math.max(...sorted.map(word => word.x + word.width))
    const bottom = Math.max(...sorted.map(word => word.y + word.height))
    return {
      text: sorted.map(word => word.text).join(' '),
      x,
      y,
      width: Math.max(1, right - x),
      height: Math.max(1, bottom - y),
    }
  }).sort((a, b) => a.y - b.y || a.x - b.x)
}

interface BuildDependencies {
  readSource: (sourceId: string) => Promise<Uint8Array>
}

async function drawPageAnnotations(
  page: PDFPage,
  annotations: readonly Annotation[],
  pageInfo: PageInfo,
  document: PDFDocument,
  fonts: Map<FontKey, EmbeddedFont>,
  getImage: (sourceId: string) => Promise<PDFImage>,
  ocrWords: readonly OcrWord[] | undefined,
): Promise<void> {
  const displayHeight = pageDisplaySize(pageInfo).height
  const hasOcr = ocrWords !== undefined && ocrWords.length > 0
  if (annotations.length > 0 || hasOcr) {
    page.pushOperators(pushGraphicsState(), concatTransformationMatrix(...pageAnnotationTransform(pageInfo)))
    for (const annotation of annotations) {
      switch (annotation.type) {
        case 'text':
          await drawTextAnnotation(page, annotation, displayHeight, await embeddedFont(document, fonts, fontKey(annotation)))
          break
        case 'highlight':
          page.drawRectangle({
            x: annotation.x,
            y: displayHeight - annotation.y - annotation.height,
            width: annotation.width,
            height: annotation.height,
            color: parseColor(annotation.color),
            opacity: annotation.opacity ?? 0.38,
          })
          break
        case 'rect':
          drawRectAnnotation(page, annotation, displayHeight)
          break
        case 'ink':
          drawInkAnnotation(page, annotation, displayHeight)
          break
        case 'strike':
        case 'underline':
          drawRuleAnnotation(page, annotation, displayHeight)
          break
        case 'redact':
          drawRedactAnnotation(page, annotation, displayHeight)
          break
        case 'image': {
          const embedded = await getImage((annotation as ImageAnnotation).sourceId)
          page.drawImage(embedded, {
            x: annotation.x,
            y: displayHeight - annotation.y - annotation.height,
            width: annotation.width,
            height: annotation.height,
            opacity: annotation.opacity ?? 1,
          })
          break
        }
        case 'note':
          break // Added as a PDF text annotation below, outside the page transform.
      }
    }
    if (hasOcr && ocrWords !== undefined) {
      const embedded = await embeddedFont(document, fonts, 'sans:regular')
      for (const line of groupOcrLines(ocrWords)) {
        const text = sanitizeForFont(line.text, embedded.supported)
        if (text === '') continue
        const size = Math.max(3, line.height * 0.92)
        page.drawText(text, {
          x: line.x,
          y: displayHeight - (line.y + line.height * 0.82),
          size,
          font: embedded.font,
          color: rgb(0, 0, 0),
          // Invisible but selectable/searchable, like a classic OCR text layer.
          opacity: 0,
        })
      }
    }
    page.pushOperators(popGraphicsState())
  }
  for (const annotation of annotations) {
    if (annotation.type === 'note') addNoteAnnotation(page, annotation, pageInfo, document)
  }
}

/**
 * Build the authoritative PDF for a project: pages in order, rotations, metadata, and annotations.
 * This same function serves the editor preview, the download endpoint, and the agent export tool.
 */
export async function buildProjectPdf(
  project: Project,
  dependencies: BuildDependencies,
  options: { annotations?: boolean; forms?: boolean; ocrText?: boolean } = {},
): Promise<Uint8Array> {
  const output = await PDFDocument.create()
  output.registerFontkit(fontkit)
  const sourcesById = new Map(project.sources.map(source => [source.id, source]))
  const sourceDocuments = new Map<string, PDFDocument>()
  const fonts = new Map<FontKey, EmbeddedFont>()
  const images = new Map<string, PDFImage>()
  const annotationsByPage = new Map<string, Annotation[]>()
  for (const annotation of project.annotations) {
    const list = annotationsByPage.get(annotation.pageId)
    if (list === undefined) annotationsByPage.set(annotation.pageId, [annotation])
    else list.push(annotation)
  }
  const ocrByPage = new Map((project.ocr ?? []).map(entry => [entry.pageId, entry]))
  const formValuesBySource = new Map<string, Map<string, string>>()
  if (project.form !== undefined && options.forms !== false) {
    for (const field of project.form) {
      if (field.value === null) continue
      let values = formValuesBySource.get(field.sourceId)
      if (values === undefined) {
        values = new Map()
        formValuesBySource.set(field.sourceId, values)
      }
      values.set(field.name, field.value)
    }
  }
  const getImage = async (sourceId: string): Promise<PDFImage> => {
    const cached = images.get(sourceId)
    if (cached !== undefined) return cached
    const source = sourcesById.get(sourceId)
    if (source === undefined || source.kind !== 'image') {
      throw new PdfStudioError('INVALID_PROJECT', `Image source "${sourceId}" is missing.`)
    }
    const bytes = await dependencies.readSource(sourceId)
    const meta = imageMetadata(bytes)
    const embedded = meta.mime === 'image/png' ? await output.embedPng(bytes) : await output.embedJpg(bytes)
    images.set(sourceId, embedded)
    return embedded
  }
  const getSourceDocument = async (sourceId: string): Promise<PDFDocument> => {
    const cached = sourceDocuments.get(sourceId)
    if (cached !== undefined) return cached
    let bytes = await dependencies.readSource(sourceId)
    const formValues = formValuesBySource.get(sourceId)
    if (formValues !== undefined && formValues.size > 0) {
      // Flattened form values survive page copying; AcroForms do not.
      bytes = await fillAndFlattenSource(bytes, formValues)
    }
    let source: PDFDocument
    try {
      source = await PDFDocument.load(bytes, { updateMetadata: false })
    } catch (error) {
      throw new PdfStudioError('INVALID_PDF', `A stored source PDF could not be opened: ${errorMessage(error)}`)
    }
    sourceDocuments.set(sourceId, source)
    return source
  }
  for (const pageInfo of project.pages) {
    let page: PDFPage
    if (pageInfo.sourceId === null) {
      page = output.addPage([pageInfo.width, pageInfo.height])
    } else if (sourcesById.get(pageInfo.sourceId)?.kind === 'image') {
      const embedded = await getImage(pageInfo.sourceId)
      page = output.addPage([pageInfo.width, pageInfo.height])
      page.drawImage(embedded, { x: 0, y: 0, width: pageInfo.width, height: pageInfo.height })
    } else {
      const source = await getSourceDocument(pageInfo.sourceId)
      if (pageInfo.sourcePageIndex >= source.getPageCount()) {
        throw new PdfStudioError('INVALID_PROJECT', `Page "${pageInfo.id}" points past the end of its source PDF.`)
      }
      const [copied] = await output.copyPages(source, [pageInfo.sourcePageIndex])
      if (copied === undefined) throw new PdfStudioError('INVALID_PROJECT', `Page "${pageInfo.id}" could not be copied.`)
      page = output.addPage(copied)
    }
    page.setRotation(degrees(pageInfo.rotation))
    const pageAnnotations = options.annotations === false ? [] : annotationsByPage.get(pageInfo.id) ?? []
    const ocrWords = options.ocrText === false ? undefined : ocrByPage.get(pageInfo.id)?.words
    await drawPageAnnotations(page, pageAnnotations, pageInfo, output, fonts, getImage, ocrWords)
  }
  const meta = project.meta
  output.setTitle(meta.title ?? project.name)
  if (meta.author !== undefined) output.setAuthor(meta.author)
  if (meta.subject !== undefined) output.setSubject(meta.subject)
  if (meta.keywords !== undefined) output.setKeywords(meta.keywords.split(/[,\n]+/).map(keyword => keyword.trim()).filter(Boolean))
  output.setCreator('PDF Studio for DeepSeek Harness')
  output.setProducer('PDF Studio • DeepSeek Harness')
  const stamp = new Date(project.updatedAt)
  if (!Number.isNaN(stamp.getTime())) {
    output.setCreationDate(stamp)
    output.setModificationDate(stamp)
  }
  return output.save()
}
