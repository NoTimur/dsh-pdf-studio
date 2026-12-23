/** Pure project operations shared by the browser editor and the agent tools. */
import { PdfStudioError } from './errors'
import {
  A4_HEIGHT,
  A4_WIDTH,
  ALLOWED_ROTATIONS,
  FONT_FAMILIES,
  MAX_ANNOTATIONS,
  MAX_INK_POINTS,
  MAX_PAGES,
  type Annotation,
  type FontFamily,
  type FormField,
  type HighlightAnnotation,
  type ImageAnnotation,
  type InkAnnotation,
  type NoteAnnotation,
  type OcrPage,
  type OcrWord,
  type PageInfo,
  type PageRotation,
  type Project,
  type ProjectDraft,
  type ProjectMeta,
  type RectAnnotation,
  type RedactAnnotation,
  type SourceInfo,
  type StrikeAnnotation,
  type TextAnnotation,
  type UnderlineAnnotation,
} from './types'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/
const COLOR_PATTERN = /^#[0-9a-f]{6}$/i
const META_LIMITS: Record<keyof ProjectMeta, number> = {
  title: 300,
  author: 200,
  subject: 600,
  keywords: 600,
}
const MIN_PAGE_EDGE = 36
const MAX_PAGE_EDGE = 20000

/** Build a short, filesystem-safe identifier. */
export function newId(prefix: 'prj' | 'src' | 'pg' | 'an'): string {
  const random = globalThis.crypto?.randomUUID?.().replaceAll('-', '').slice(0, 12)
    ?? (() => {
      const bytes = new Uint8Array(6)
      if (globalThis.crypto?.getRandomValues !== undefined) globalThis.crypto.getRandomValues(bytes)
      else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256)
      return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
    })()
  return `${prefix}_${random}`
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function invalid(message: string): never {
  throw new PdfStudioError('INVALID_PROJECT', message)
}

function checkId(value: unknown, label: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) invalid(`${label} must be a short identifier.`)
  return value
}

function finiteNumber(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    invalid(`${label} must be a number between ${min} and ${max}.`)
  }
  return value
}

function checkRotation(value: unknown, label = 'rotation'): PageRotation {
  if (typeof value !== 'number' || !ALLOWED_ROTATIONS.includes(value as PageRotation)) {
    invalid(`${label} must be 0, 90, 180, or 270.`)
  }
  return value as PageRotation
}

export function normalizeRotation(value: number): PageRotation {
  const normalized = ((Math.round(value / 90) * 90) % 360 + 360) % 360
  return normalized as PageRotation
}

export function colorHex(value: unknown, label: string): string {
  if (typeof value !== 'string') invalid(`${label} must be a hex color such as #1f2937.`)
  let text = value.trim().toLowerCase()
  if (/^#[0-9a-f]{3}$/.test(text)) text = `#${text[1]}${text[1]}${text[2]}${text[2]}${text[3]}${text[3]}`
  if (!COLOR_PATTERN.test(text)) invalid(`${label} must be a hex color such as #1f2937.`)
  return text
}

function checkOpacity(value: unknown): number | undefined {
  if (value === undefined) return undefined
  return finiteNumber(value, 'opacity', 0, 1)
}

function checkName(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') invalid(`${label} is required.`)
  const trimmed = value.trim()
  if (trimmed.length > max) invalid(`${label} must be at most ${max} characters.`)
  return trimmed
}

function validateSource(value: unknown): SourceInfo {
  if (!isRecord(value)) invalid('Each source must be an object.')
  const id = checkId(value.id, 'Source id')
  const name = checkName(value.name, 'Source name', 220)
  if (value.kind !== 'pdf' && value.kind !== 'image') invalid('Source kind must be pdf or image.')
  const size = finiteNumber(value.size, 'Source size', 1, 512 * 1024 * 1024)
  if (value.kind === 'pdf') {
    const pageCount = finiteNumber(value.pageCount, 'PDF page count', 1, MAX_PAGES)
    if (!Number.isInteger(pageCount)) invalid('PDF page count must be an integer.')
    return { id, name, kind: 'pdf', size, pageCount }
  }
  const width = finiteNumber(value.width, 'Image width', 1, 100000)
  const height = finiteNumber(value.height, 'Image height', 1, 100000)
  return { id, name, kind: 'image', size, width, height }
}

function validatePage(value: unknown): PageInfo {
  if (!isRecord(value)) invalid('Each page must be an object.')
  const id = checkId(value.id, 'Page id')
  const rotation = checkRotation(value.rotation)
  const width = finiteNumber(value.width, 'Page width', MIN_PAGE_EDGE, MAX_PAGE_EDGE)
  const height = finiteNumber(value.height, 'Page height', MIN_PAGE_EDGE, MAX_PAGE_EDGE)
  if (value.sourceId === null || value.sourceId === undefined) {
    if (value.sourcePageIndex !== undefined && value.sourcePageIndex !== 0) {
      invalid('A blank page has no source page index.')
    }
    return { id, sourceId: null, sourcePageIndex: 0, rotation, width, height }
  }
  const sourceId = checkId(value.sourceId, 'Page source id')
  const sourcePageIndex = finiteNumber(value.sourcePageIndex, 'Source page index', 0, MAX_PAGES)
  if (!Number.isInteger(sourcePageIndex)) invalid('Source page index must be an integer.')
  const cropX = value.cropX === undefined ? undefined : finiteNumber(value.cropX, 'Crop box x', -MAX_PAGE_EDGE, MAX_PAGE_EDGE)
  const cropY = value.cropY === undefined ? undefined : finiteNumber(value.cropY, 'Crop box y', -MAX_PAGE_EDGE, MAX_PAGE_EDGE)
  return {
    id,
    sourceId,
    sourcePageIndex,
    rotation,
    width,
    height,
    ...cropX === undefined ? {} : { cropX },
    ...cropY === undefined ? {} : { cropY },
  }
}

function validateBase(value: Record<string, unknown>): { id: string; pageId: string; x: number; y: number; width: number; height: number; opacity?: number } {
  return {
    id: checkId(value.id, 'Annotation id'),
    pageId: checkId(value.pageId, 'Annotation page id'),
    x: finiteNumber(value.x, 'Annotation x', -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
    y: finiteNumber(value.y, 'Annotation y', -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
    width: finiteNumber(value.width, 'Annotation width', 0.5, MAX_PAGE_EDGE),
    height: finiteNumber(value.height, 'Annotation height', 0.5, MAX_PAGE_EDGE),
    ...value.opacity === undefined ? {} : { opacity: checkOpacity(value.opacity) },
  }
}

function validateAnnotation(value: unknown): Annotation {
  if (!isRecord(value)) invalid('Each annotation must be an object.')
  const base = validateBase(value)
  switch (value.type) {
    case 'text': {
      if (typeof value.text !== 'string' || value.text.length > 20000) invalid('Text annotations need text of at most 20,000 characters.')
      if (value.text.trim() === '') invalid('Text annotations cannot be empty.')
      let sourceItemIndex: number | undefined
      if (value.sourceItemIndex !== undefined) {
        sourceItemIndex = finiteNumber(value.sourceItemIndex, 'Text source item index', 0, 100000)
        if (!Number.isInteger(sourceItemIndex)) invalid('Text source item index must be an integer.')
      }
      let fontFamily: FontFamily | undefined
      if (value.fontFamily !== undefined) {
        if (typeof value.fontFamily !== 'string' || !(FONT_FAMILIES as readonly string[]).includes(value.fontFamily)) {
          invalid('Text font family must be sans, serif, classic, mono, or condensed.')
        }
        fontFamily = value.fontFamily as FontFamily
      }
      const text: TextAnnotation = {
        ...base,
        type: 'text',
        text: value.text,
        fontSize: finiteNumber(value.fontSize, 'Font size', 4, 400),
        color: colorHex(value.color, 'Text color'),
        ...value.bold === true ? { bold: true } : {},
        ...value.italic === true ? { italic: true } : {},
        ...fontFamily === undefined ? {} : { fontFamily },
        ...value.underline === true ? { underline: true } : {},
        ...value.strikethrough === true ? { strikethrough: true } : {},
        ...value.align === 'center' || value.align === 'right' ? { align: value.align } : {},
        ...value.background === undefined || value.background === null
          ? {}
          : { background: colorHex(value.background, 'Text background') },
        ...sourceItemIndex === undefined ? {} : { sourceItemIndex },
      }
      return text
    }
    case 'highlight': {
      const highlight: HighlightAnnotation = {
        ...base,
        opacity: base.opacity ?? 0.38,
        type: 'highlight',
        color: colorHex(value.color, 'Highlight color'),
      }
      return highlight
    }
    case 'rect': {
      const rect: RectAnnotation = {
        ...base,
        type: 'rect',
        strokeColor: colorHex(value.strokeColor, 'Shape color'),
        strokeWidth: finiteNumber(value.strokeWidth, 'Stroke width', 0, 80),
        ...value.fillColor === undefined || value.fillColor === null
          ? {}
          : { fillColor: colorHex(value.fillColor, 'Fill color') },
      }
      return rect
    }
    case 'ink': {
      if (!Array.isArray(value.points) || value.points.length > MAX_INK_POINTS) {
        invalid(`Ink annotations need at most ${MAX_INK_POINTS} points.`)
      }
      const points: Array<[number, number]> = value.points.map((point, index) => {
        if (!Array.isArray(point) || point.length !== 2) invalid(`Ink point ${index + 1} must be [x, y].`)
        return [
          finiteNumber(point[0], `Ink point ${index + 1} x`, -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
          finiteNumber(point[1], `Ink point ${index + 1} y`, -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
        ]
      })
      if (points.length < 2) invalid('Ink annotations need at least two points.')
      const bounds = boundsOfPoints(points)
      const ink: InkAnnotation = {
        ...base,
        ...bounds,
        type: 'ink',
        points,
        color: colorHex(value.color, 'Ink color'),
        strokeWidth: finiteNumber(value.strokeWidth, 'Stroke width', 0.2, 80),
      }
      return ink
    }
    case 'image': {
      const image: ImageAnnotation = {
        ...base,
        type: 'image',
        sourceId: checkId(value.sourceId, 'Image source id'),
      }
      return image
    }
    case 'strike': {
      const strike: StrikeAnnotation = {
        ...base,
        type: 'strike',
        color: colorHex(value.color, 'Rule color'),
        strokeWidth: finiteNumber(value.strokeWidth, 'Rule thickness', 0.2, 40),
      }
      return strike
    }
    case 'underline': {
      const underline: UnderlineAnnotation = {
        ...base,
        type: 'underline',
        color: colorHex(value.color, 'Rule color'),
        strokeWidth: finiteNumber(value.strokeWidth, 'Rule thickness', 0.2, 40),
      }
      return underline
    }
    case 'note': {
      if (typeof value.text !== 'string' || value.text.length > 20000) invalid('Notes need text of at most 20,000 characters.')
      const note: NoteAnnotation = {
        ...base,
        type: 'note',
        text: value.text,
        color: colorHex(value.color, 'Note color'),
      }
      return note
    }
    case 'redact': {
      const redact: RedactAnnotation = {
        ...base,
        type: 'redact',
        fillColor: colorHex(value.fillColor, 'Redaction color'),
      }
      return redact
    }
    default:
      invalid('Annotation type must be text, highlight, rect, ink, image, strike, underline, note, or redact.')
  }
}

const MAX_OCR_WORDS = 20000

function validateOcrPages(value: unknown, pageById: Map<string, PageInfo>): OcrPage[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) invalid('ocr must be an array.')
  return value.map((entry, index) => {
    if (!isRecord(entry)) invalid(`OCR entry ${index + 1} must be an object.`)
    const pageId = checkId(entry.pageId, 'OCR page id')
    if (!pageById.has(pageId)) invalid(`OCR entry ${index + 1} references a missing page.`)
    if (typeof entry.language !== 'string' || !/^[a-z_+]{1,64}$/.test(entry.language)) invalid('OCR language is invalid.')
    if (!Array.isArray(entry.words) || entry.words.length > MAX_OCR_WORDS) invalid(`An OCR page can have at most ${MAX_OCR_WORDS} words.`)
    const words: OcrWord[] = entry.words.map((word: unknown, wordIndex: number) => {
      if (!isRecord(word)) invalid(`OCR word ${wordIndex + 1} must be an object.`)
      if (typeof word.text !== 'string' || word.text.length > 400) invalid(`OCR word ${wordIndex + 1} needs short text.`)
      return {
        text: word.text,
        x: finiteNumber(word.x, `OCR word ${wordIndex + 1} x`, -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
        y: finiteNumber(word.y, `OCR word ${wordIndex + 1} y`, -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
        width: finiteNumber(word.width, `OCR word ${wordIndex + 1} width`, 0, MAX_PAGE_EDGE),
        height: finiteNumber(word.height, `OCR word ${wordIndex + 1} height`, 0, MAX_PAGE_EDGE),
        confidence: finiteNumber(word.confidence, `OCR word ${wordIndex + 1} confidence`, 0, 100),
        ...typeof word.line === 'number' && Number.isInteger(word.line) && word.line >= 0 && word.line <= 100000
          ? { line: word.line }
          : {},
      }
    })
    return { pageId, language: entry.language, words, createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString() }
  })
}

const FORM_FIELD_TYPES: ReadonlyArray<FormField['type']> = ['text', 'checkbox', 'radio', 'select', 'signature', 'unknown']

function validateFormFields(value: unknown, sourceById: Map<string, SourceInfo>, pageById: Map<string, PageInfo>): FormField[] | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value) || value.length > 5000) invalid('form must be an array of at most 5,000 fields.')
  const names = new Set<string>()
  return value.map((entry, index) => {
    if (!isRecord(entry)) invalid(`Form field ${index + 1} must be an object.`)
    const name = checkId(String(entry.name ?? ''), `Form field ${index + 1} name`)
    if (names.has(name)) invalid(`Duplicate form field "${name}".`)
    names.add(name)
    const type = entry.type as FormField['type']
    if (!FORM_FIELD_TYPES.includes(type)) invalid(`Form field "${name}" has an unknown type.`)
    const sourceId = checkId(entry.sourceId, `Form field "${name}" source`)
    if (!sourceById.has(sourceId)) invalid(`Form field "${name}" references a missing source.`)
    const pageId = entry.pageId === undefined || entry.pageId === null ? null : checkId(entry.pageId, `Form field "${name}" page`)
    if (pageId !== null && !pageById.has(pageId)) invalid(`Form field "${name}" references a missing page.`)
    const rawRect = entry.rect
    if (rawRect !== undefined && rawRect !== null && !isRecord(rawRect)) invalid(`Form field "${name}" rect must be an object.`)
    const rect = rawRect === undefined || rawRect === null
      ? null
      : {
          x: finiteNumber(rawRect.x, 'Form field x', -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
          y: finiteNumber(rawRect.y, 'Form field y', -MAX_PAGE_EDGE, MAX_PAGE_EDGE),
          width: finiteNumber(rawRect.width, 'Form field width', 0, MAX_PAGE_EDGE),
          height: finiteNumber(rawRect.height, 'Form field height', 0, MAX_PAGE_EDGE),
        }
    return {
      name,
      type,
      sourceId,
      pageId,
      rect,
      options: Array.isArray(entry.options)
        ? entry.options.slice(0, 1000).map(option => String(option).slice(0, 500))
        : [],
      value: entry.value === undefined || entry.value === null ? null : String(entry.value).slice(0, 20000),
      readOnly: entry.readOnly === true,
      required: entry.required === true,
      ...entry.multiline === true ? { multiline: true } : {},
      ...Number.isInteger(entry.maxLength) && (entry.maxLength as number) >= 0 ? { maxLength: entry.maxLength as number } : {},
    }
  })
}

export function validateMeta(value: unknown): ProjectMeta {
  if (value === undefined) return {}
  if (!isRecord(value)) invalid('Project metadata must be an object.')
  const meta: ProjectMeta = {}
  for (const key of Object.keys(META_LIMITS) as Array<keyof ProjectMeta>) {
    const raw = value[key]
    if (raw === undefined || raw === null) continue
    if (typeof raw !== 'string') invalid(`Metadata ${key} must be text.`)
    const trimmed = raw.trim()
    if (trimmed.length > META_LIMITS[key]) invalid(`Metadata ${key} must be at most ${META_LIMITS[key]} characters.`)
    if (trimmed !== '') meta[key] = trimmed
  }
  return meta
}

/** Validate and normalize a full editable project draft. */
export function validateDraft(value: unknown): ProjectDraft {
  if (!isRecord(value)) invalid('The project draft must be an object.')
  const name = checkName(value.name, 'Project name', 160)
  if (!Array.isArray(value.sources)) invalid('sources must be an array.')
  if (!Array.isArray(value.pages)) invalid('pages must be an array.')
  if (!Array.isArray(value.annotations)) invalid('annotations must be an array.')
  if (value.sources.length > 2000) invalid('Too many sources in one project.')
  if (value.pages.length > MAX_PAGES) invalid(`A project can have at most ${MAX_PAGES} pages.`)
  if (value.annotations.length > MAX_ANNOTATIONS) invalid(`A project can have at most ${MAX_ANNOTATIONS} annotations.`)
  const sources = value.sources.map(validateSource)
  const pages = value.pages.map(validatePage)
  const annotations = value.annotations.map(validateAnnotation)
  const sourceById = new Map<string, SourceInfo>()
  for (const source of sources) {
    if (sourceById.has(source.id)) invalid(`Duplicate source id "${source.id}".`)
    sourceById.set(source.id, source)
  }
  const pageById = new Map<string, PageInfo>()
  for (const page of pages) {
    if (pageById.has(page.id)) invalid(`Duplicate page id "${page.id}".`)
    pageById.set(page.id, page)
    if (page.sourceId !== null) {
      const source = sourceById.get(page.sourceId)
      if (source === undefined) invalid(`Page "${page.id}" references missing source "${page.sourceId}".`)
      if (source.kind === 'image') {
        // Flattened or redacted pages are drawn from a full-bleed image.
        if (page.sourcePageIndex !== 0) invalid(`Image page "${page.id}" must reference image index 0.`)
      } else if (source.kind !== 'pdf') {
        invalid(`Page "${page.id}" must reference a PDF or image source.`)
      }
      if (source.kind === 'pdf' && page.sourcePageIndex >= (source.pageCount ?? 0)) {
        invalid(`Page "${page.id}" references page ${page.sourcePageIndex + 1} of a ${source.pageCount}-page PDF.`)
      }
    }
  }
  const annotationIds = new Set<string>()
  for (const annotation of annotations) {
    if (annotationIds.has(annotation.id)) invalid(`Duplicate annotation id "${annotation.id}".`)
    annotationIds.add(annotation.id)
    if (!pageById.has(annotation.pageId)) invalid(`Annotation "${annotation.id}" references a missing page.`)
    if (annotation.type === 'image') {
      const source = sourceById.get(annotation.sourceId)
      if (source === undefined) invalid(`Image annotation "${annotation.id}" references a missing source.`)
      if (source.kind !== 'image') invalid(`Image annotation "${annotation.id}" must reference an image source.`)
    }
  }
  const ocr = validateOcrPages(value.ocr, pageById)
  const form = validateFormFields(value.form, sourceById, pageById)
  return { name, sources, pages, annotations, meta: validateMeta(value.meta), ...ocr === undefined ? {} : { ocr }, ...form === undefined ? {} : { form } }
}

export function draftOf(project: Project): ProjectDraft {
  return {
    name: project.name,
    sources: project.sources,
    pages: project.pages,
    annotations: project.annotations,
    meta: project.meta,
    ...project.ocr === undefined ? {} : { ocr: project.ocr },
    ...project.form === undefined ? {} : { form: project.form },
  }
}

export function pageDisplaySize(page: Pick<PageInfo, 'width' | 'height' | 'rotation'>): { width: number; height: number } {
  return page.rotation === 90 || page.rotation === 270
    ? { width: page.height, height: page.width }
    : { width: page.width, height: page.height }
}

export function rectOf(annotation: Annotation): Rect {
  return { x: annotation.x, y: annotation.y, width: annotation.width, height: annotation.height }
}

function boundsOfPoints(points: ReadonlyArray<readonly [number, number]>): Rect {
  if (points.length === 0) return { x: 0, y: 0, width: 1, height: 1 }
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of points) {
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
  }
  return { x: minX, y: minY, width: Math.max(0.5, maxX - minX), height: Math.max(0.5, maxY - minY) }
}

function rotateRect(rect: Rect, delta: PageRotation, oldWidth: number, oldHeight: number): Rect {
  switch (delta) {
    case 90:
      return { x: oldHeight - (rect.y + rect.height), y: rect.x, width: rect.height, height: rect.width }
    case 180:
      return { x: oldWidth - (rect.x + rect.width), y: oldHeight - (rect.y + rect.height), width: rect.width, height: rect.height }
    case 270:
      return { x: rect.y, y: oldWidth - (rect.x + rect.width), width: rect.height, height: rect.width }
    default:
      return rect
  }
}

function rotatePoint(point: readonly [number, number], delta: PageRotation, oldWidth: number, oldHeight: number): [number, number] {
  switch (delta) {
    case 90: return [oldHeight - point[1], point[0]]
    case 180: return [oldWidth - point[0], oldHeight - point[1]]
    case 270: return [point[1], oldWidth - point[0]]
    default: return [point[0], point[1]]
  }
}

/** Rotate one annotation's displayed box when its page turns clockwise. */
export function rotateAnnotation<T extends Annotation>(annotation: T, delta: PageRotation, oldWidth: number, oldHeight: number): T {
  if (delta === 0) return annotation
  if (annotation.type === 'ink') {
    const points = annotation.points.map(point => rotatePoint(point, delta, oldWidth, oldHeight))
    return { ...annotation, ...boundsOfPoints(points), points }
  }
  return { ...annotation, ...rotateRect(rectOf(annotation), delta, oldWidth, oldHeight) }
}

/** Move an annotation by a delta in displayed page points. */
export function translateAnnotation<T extends Annotation>(annotation: T, dx: number, dy: number): T {
  if (annotation.type === 'ink') {
    return {
      ...annotation,
      x: annotation.x + dx,
      y: annotation.y + dy,
      points: annotation.points.map(([x, y]) => [x + dx, y + dy] as [number, number]),
    }
  }
  return { ...annotation, x: annotation.x + dx, y: annotation.y + dy }
}

/** Set a new bounding box, scaling ink strokes with it. */
export function resizeAnnotation<T extends Annotation>(annotation: T, next: Rect): T {
  if (annotation.type !== 'ink' || annotation.width <= 0 || annotation.height <= 0) {
    return { ...annotation, ...next }
  }
  const sx = next.width / annotation.width
  const sy = next.height / annotation.height
  return {
    ...annotation,
    ...next,
    points: annotation.points.map(([x, y]) => [
      next.x + (x - annotation.x) * sx,
      next.y + (y - annotation.y) * sy,
    ] as [number, number]),
  }
}

/** Rough wrapped height so the editor's selection box stays close to the rendered text. */
export function estimateTextBoxHeight(annotation: Pick<TextAnnotation, 'text' | 'width' | 'fontSize'>): number {
  const averageGlyph = Math.max(1, annotation.fontSize * 0.54)
  const maxChars = Math.max(1, Math.floor(annotation.width / averageGlyph))
  let lines = 0
  for (const paragraph of annotation.text.split('\n')) {
    lines += Math.max(1, Math.ceil(paragraph.length / maxChars))
  }
  return Math.max(annotation.fontSize * 1.35 + 4, lines * annotation.fontSize * 1.35 + 4)
}

function pageIndex(project: ProjectDraft, pageId: string): number {
  const index = project.pages.findIndex(page => page.id === pageId)
  if (index < 0) throw new PdfStudioError('BAD_REQUEST', `Page "${pageId}" was not found.`)
  return index
}

/** Rotate a page clockwise and rotate its annotations with it. */
export function rotatePage(project: ProjectDraft, pageId: string, delta: number): ProjectDraft {
  const step = normalizeRotation(delta)
  if (!ALLOWED_ROTATIONS.includes(step)) throw new PdfStudioError('BAD_REQUEST', 'Rotation must be a multiple of 90 degrees.')
  const index = pageIndex(project, pageId)
  const page = project.pages[index]!
  if (step === 0) return project
  const old = pageDisplaySize(page)
  const nextRotation = ((page.rotation + step) % 360) as PageRotation
  const pages = project.pages.slice()
  pages[index] = { ...page, rotation: nextRotation }
  const annotations = project.annotations.map(annotation =>
    annotation.pageId === pageId ? rotateAnnotation(annotation, step, old.width, old.height) : annotation)
  return { ...project, pages, annotations }
}

/** Rotate every page clockwise. */
export function rotateAllPages(project: ProjectDraft, delta: number): ProjectDraft {
  let next = project
  for (const page of project.pages) next = rotatePage(next, page.id, delta)
  return next
}

/** Remove pages and their annotations. At least one page and one source are left to callers' policy. */
export function deletePages(project: ProjectDraft, pageIds: readonly string[]): ProjectDraft {
  if (pageIds.length === 0) throw new PdfStudioError('BAD_REQUEST', 'Choose at least one page to delete.')
  const ids = new Set(pageIds)
  for (const id of ids) pageIndex(project, id)
  const remaining = project.pages.filter(page => !ids.has(page.id))
  const form = project.form?.map(field => {
    if (field.pageId === null || !ids.has(field.pageId)) return field
    const removed = project.pages.find(page => page.id === field.pageId)
    const replacement = removed === undefined
      ? undefined
      : remaining.find(page => page.sourceId === removed.sourceId && page.sourcePageIndex === removed.sourcePageIndex)
    return { ...field, pageId: replacement?.id ?? null }
  })
  return {
    ...project,
    pages: remaining,
    annotations: project.annotations.filter(annotation => !ids.has(annotation.pageId)),
    ocr: project.ocr?.filter(entry => !ids.has(entry.pageId)),
    form,
  }
}

/** Insert a copy of one page directly after it, including copies of its annotations. */
export function duplicatePage(project: ProjectDraft, pageId: string): ProjectDraft {
  const index = pageIndex(project, pageId)
  if (project.pages.length >= MAX_PAGES) {
    throw new PdfStudioError('BAD_REQUEST', `A project can have at most ${MAX_PAGES} pages.`)
  }
  const source = project.pages[index]!
  const copy: PageInfo = { ...source, id: newId('pg') }
  const originals = project.annotations.filter(annotation => annotation.pageId === pageId)
  if (project.annotations.length + originals.length > MAX_ANNOTATIONS) {
    throw new PdfStudioError('BAD_REQUEST', `A project can have at most ${MAX_ANNOTATIONS} annotations.`)
  }
  const copied = originals.map(annotation => ({ ...annotation, id: newId('an'), pageId: copy.id }))
  const pages = project.pages.slice()
  pages.splice(index + 1, 0, copy)
  const copiedOcr = project.ocr?.filter(entry => entry.pageId === pageId).map(entry => ({ ...entry, pageId: copy.id })) ?? []
  return {
    ...project,
    pages,
    annotations: [...project.annotations, ...copied],
    ...copiedOcr.length === 0 ? {} : { ocr: [...(project.ocr ?? []), ...copiedOcr] },
  }
}

/** Duplicate pages in order; each copy lands directly after its source. */
export function duplicatePages(project: ProjectDraft, pageIds: readonly string[]): ProjectDraft {
  if (pageIds.length === 0) throw new PdfStudioError('BAD_REQUEST', 'Choose at least one page to duplicate.')
  let next = project
  for (const id of pageIds) next = duplicatePage(next, id)
  return next
}

/** Move a page to its final zero-based index. */
export function movePage(project: ProjectDraft, pageId: string, toIndex: number): ProjectDraft {
  const from = pageIndex(project, pageId)
  if (!Number.isFinite(toIndex)) throw new PdfStudioError('BAD_REQUEST', 'The target index must be a number.')
  const pages = project.pages.slice()
  const [page] = pages.splice(from, 1)
  const target = Math.max(0, Math.min(pages.length, Math.trunc(toIndex)))
  pages.splice(target, 0, page!)
  return { ...project, pages }
}

/** Insert a blank page at an index (default: append). */
export function insertBlankPage(project: ProjectDraft, options: { index?: number; width?: number; height?: number } = {}): ProjectDraft {
  if (project.pages.length >= MAX_PAGES) throw new PdfStudioError('BAD_REQUEST', `A project can have at most ${MAX_PAGES} pages.`)
  const width = finiteNumber(options.width ?? A4_WIDTH, 'Page width', MIN_PAGE_EDGE, MAX_PAGE_EDGE)
  const height = finiteNumber(options.height ?? A4_HEIGHT, 'Page height', MIN_PAGE_EDGE, MAX_PAGE_EDGE)
  const page: PageInfo = {
    id: newId('pg'),
    sourceId: null,
    sourcePageIndex: 0,
    rotation: 0,
    width,
    height,
  }
  const pages = project.pages.slice()
  const index = options.index === undefined ? pages.length : Math.max(0, Math.min(pages.length, Math.trunc(options.index)))
  pages.splice(index, 0, page)
  return { ...project, pages }
}

/** Register a source and insert its pages at an index (default: append). */
export function addSourcePages(
  project: ProjectDraft,
  source: SourceInfo,
  pages: readonly PageInfo[],
  index?: number,
): ProjectDraft {
  if (project.pages.length + pages.length > MAX_PAGES) {
    throw new PdfStudioError('BAD_REQUEST', `A project can have at most ${MAX_PAGES} pages.`)
  }
  if (source.kind === 'pdf' && pages.some(page => page.sourceId !== source.id)) {
    throw new PdfStudioError('BAD_REQUEST', 'Pages must belong to the PDF source being added.')
  }
  const known = project.sources.some(candidate => candidate.id === source.id)
  const existingPageIds = new Set(project.pages.map(page => page.id))
  for (const page of pages) {
    if (existingPageIds.has(page.id)) throw new PdfStudioError('BAD_REQUEST', `Page id "${page.id}" already exists.`)
  }
  const normalizedPages = source.kind === 'pdf'
    ? pages
    : []
  const orderedPages = project.pages.slice()
  const at = index === undefined ? orderedPages.length : Math.max(0, Math.min(orderedPages.length, Math.trunc(index)))
  orderedPages.splice(at, 0, ...normalizedPages)
  return {
    ...project,
    sources: known ? project.sources : [...project.sources, source],
    pages: orderedPages,
  }
}

/** Append a validated source file's pages. */
export function appendSourcePages(project: ProjectDraft, source: SourceInfo, pages: readonly PageInfo[]): ProjectDraft {
  return addSourcePages(project, source, pages)
}

/** Add extracted form fields to a draft, ignoring names the project already knows. */
export function appendFormFields(project: ProjectDraft, fields: readonly FormField[]): ProjectDraft {
  if (fields.length === 0) return project
  const known = new Set((project.form ?? []).map(field => field.name))
  const fresh = fields.filter(field => !known.has(field.name))
  if (fresh.length === 0) return project
  return { ...project, form: [...(project.form ?? []), ...fresh] }
}

/** Add one annotation after checking its page and id. */
export function addAnnotation(project: ProjectDraft, annotation: Annotation): ProjectDraft {
  if (project.annotations.length >= MAX_ANNOTATIONS) {
    throw new PdfStudioError('BAD_REQUEST', `A project can have at most ${MAX_ANNOTATIONS} annotations.`)
  }
  validateDraft({ ...project, annotations: [...project.annotations, annotation] })
  return { ...project, annotations: [...project.annotations, annotation] }
}

/** Replace one annotation by id. */
export function updateAnnotation(project: ProjectDraft, annotation: Annotation): ProjectDraft {
  if (!project.annotations.some(candidate => candidate.id === annotation.id)) {
    throw new PdfStudioError('BAD_REQUEST', `Annotation "${annotation.id}" was not found.`)
  }
  validateDraft({ ...project, annotations: project.annotations.map(candidate => candidate.id === annotation.id ? annotation : candidate) })
  return { ...project, annotations: project.annotations.map(candidate => candidate.id === annotation.id ? annotation : candidate) }
}

/** Remove annotations by id. Missing ids are reported instead of silently ignored. */
export function removeAnnotations(project: ProjectDraft, annotationIds: readonly string[]): ProjectDraft {
  if (annotationIds.length === 0) throw new PdfStudioError('BAD_REQUEST', 'Choose at least one annotation to remove.')
  const ids = new Set(annotationIds)
  for (const id of ids) {
    if (!project.annotations.some(annotation => annotation.id === id)) {
      throw new PdfStudioError('BAD_REQUEST', `Annotation "${id}" was not found.`)
    }
  }
  return { ...project, annotations: project.annotations.filter(annotation => !ids.has(annotation.id)) }
}

/** Update the editable metadata fields that are present. */
export function setMetadata(project: ProjectDraft, meta: ProjectMeta): ProjectDraft {
  const next: ProjectMeta = { ...project.meta, ...meta }
  for (const key of Object.keys(next) as Array<keyof ProjectMeta>) {
    if (next[key] === undefined || next[key] === '') delete next[key]
  }
  return { ...project, meta: validateMeta(next) }
}

/** Fixed-size page set for a freshly imported PDF source. */
export function pagesForSource(
  source: SourceInfo,
  dimensions: ReadonlyArray<{ width: number; height: number; rotation?: PageRotation; cropX?: number; cropY?: number }>,
): PageInfo[] {
  if (source.kind !== 'pdf') return []
  return dimensions.map((dimension, index) => ({
    id: newId('pg'),
    sourceId: source.id,
    sourcePageIndex: index,
    rotation: dimension.rotation ?? 0,
    width: dimension.width,
    height: dimension.height,
    ...dimension.cropX === undefined ? {} : { cropX: dimension.cropX },
    ...dimension.cropY === undefined ? {} : { cropY: dimension.cropY },
  }))
}

/** Human-friendly file name for a generated export. */
export function exportFileName(name: string): string {
  const base = name.trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim() || 'document'
  const withoutPdf = base.replace(/\.pdf$/i, '')
  return `${withoutPdf}.pdf`
}

/** Store or replace the OCR text layer of one page. */
export function setOcrPage(project: ProjectDraft, entry: OcrPage): ProjectDraft {
  const others = (project.ocr ?? []).filter(candidate => candidate.pageId !== entry.pageId)
  return { ...project, ocr: [...others, entry] }
}

/** Drop the OCR text layer of the given pages (every page when none are named). */
export function removeOcr(project: ProjectDraft, pageIds: readonly string[] = []): ProjectDraft {
  if (project.ocr === undefined) return project
  if (pageIds.length === 0) return { ...project, ocr: [] }
  const ids = new Set(pageIds)
  return { ...project, ocr: project.ocr.filter(entry => !ids.has(entry.pageId)) }
}

/** Set the value of one form field; null clears it. */
export function setFormFieldValue(project: ProjectDraft, name: string, value: string | null): ProjectDraft {
  const field = project.form?.find(candidate => candidate.name === name)
  if (field === undefined) throw new PdfStudioError('BAD_REQUEST', `Form field "${name}" was not found.`)
  if (field.readOnly) throw new PdfStudioError('BAD_REQUEST', `Form field "${name}" is read-only.`)
  const nextValue = value === null || value === '' ? null : value.slice(0, 20000)
  if (field.type === 'checkbox' && nextValue !== null && nextValue !== 'true' && nextValue !== 'false') {
    throw new PdfStudioError('BAD_REQUEST', 'A checkbox value must be "true" or "false".')
  }
  if (field.type === 'radio' && nextValue !== null && !field.options.includes(nextValue)) {
    throw new PdfStudioError('BAD_REQUEST', `"${nextValue}" is not an option of "${name}".`)
  }
  return {
    ...project,
    form: project.form!.map(candidate => candidate.name === name ? { ...candidate, value: nextValue } : candidate),
  }
}

/** Replace form field definitions while keeping the values already entered for fields that still exist. */
export function replaceFormFields(project: ProjectDraft, fields: FormField[]): ProjectDraft {
  const values = new Map((project.form ?? []).filter(field => field.value !== null).map(field => [field.name, field.value as string]))
  return {
    ...project,
    form: fields.map(field => ({ ...field, value: field.readOnly ? null : values.get(field.name) ?? field.value ?? null })),
  }
}

/**
 * Point a page at a full-bleed image that already shows the page in its displayed orientation.
 * Redaction marks and the OCR layer of that page are removed: the content they referred to is gone.
 */
export function flattenPageToImage(project: ProjectDraft, pageId: string, source: SourceInfo): ProjectDraft {
  if (source.kind !== 'image') throw new PdfStudioError('BAD_REQUEST', 'A flattened page needs an image source.')
  const index = pageIndex(project, pageId)
  const previous = project.pages[index]!
  const display = pageDisplaySize(previous)
  const page: PageInfo = {
    id: previous.id,
    sourceId: source.id,
    sourcePageIndex: 0,
    rotation: 0,
    width: display.width,
    height: display.height,
  }
  const pages = project.pages.slice()
  pages[index] = page
  const ids = new Set<string>()
  for (const annotation of project.annotations) {
    if (annotation.pageId === pageId && annotation.type === 'redact') ids.add(annotation.id)
  }
  const annotations = project.annotations.filter(annotation => !ids.has(annotation.id))
  let form = project.form
  if (form !== undefined && form.some(field => field.pageId === pageId)) {
    // A flattened page no longer has form widgets. Move fields to a duplicate of the same source
    // page when one exists; otherwise drop them, because their widgets are gone.
    const replacement = pages.find(candidate =>
      candidate.id !== pageId && candidate.sourceId === previous.sourceId && candidate.sourcePageIndex === previous.sourcePageIndex)
    form = form.flatMap(field => {
      if (field.pageId !== pageId) return [field]
      return replacement === undefined ? [] : [{ ...field, pageId: replacement.id }]
    })
    if (form.length === 0) form = undefined
  }
  return {
    ...project,
    sources: project.sources.some(candidate => candidate.id === source.id) ? project.sources : [...project.sources, source],
    pages,
    annotations,
    ocr: project.ocr?.filter(entry => entry.pageId !== pageId),
    form,
  }
}

/** Convert an unrotated PDF user-space rectangle (origin bottom-left) to displayed page points. */
export function formRectToDisplay(
  rect: { x: number; y: number; width: number; height: number },
  page: Pick<PageInfo, 'rotation' | 'width' | 'height' | 'cropX' | 'cropY'>,
): { x: number; y: number; width: number; height: number } {
  const upright = {
    x: rect.x - (page.cropX ?? 0),
    y: (page.cropY ?? 0) + page.height - (rect.y + rect.height),
    width: rect.width,
    height: rect.height,
  }
  return rotateRect(upright, page.rotation, page.width, page.height)
}

export function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}
