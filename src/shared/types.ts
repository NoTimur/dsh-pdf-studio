/** Shared PDF Studio data model, used by the Host service, tools, tests, and the browser editor. */

export type PageRotation = 0 | 90 | 180 | 270

export type SourceKind = 'pdf' | 'image'

export interface SourceInfo {
  id: string
  name: string
  kind: SourceKind
  /** Original file size in bytes. */
  size: number
  /** Number of pages, for PDF sources. */
  pageCount?: number
  /** Pixel dimensions, for image sources. */
  width?: number
  height?: number
}

export interface PageInfo {
  id: string
  /** Null for a blank page created in the editor. */
  sourceId: string | null
  /** Zero-based page index inside the source PDF. */
  sourcePageIndex: number
  rotation: PageRotation
  /** Unrotated visible page (CropBox) width in PDF points. */
  width: number
  /** Unrotated visible page (CropBox) height in PDF points. */
  height: number
  /** CropBox origin in unrotated page coordinates; omitted means 0. */
  cropX?: number
  cropY?: number
}

export interface AnnotationBase {
  id: string
  pageId: string
  /** Upper-left corner and size in displayed page points (origin at the top-left, y down). */
  x: number
  y: number
  width: number
  height: number
  opacity?: number
}

/** Bundled text families. `sans` is the default and the OCR text-layer font. */
export const FONT_FAMILIES = ['sans', 'serif', 'classic', 'mono', 'condensed'] as const
export type FontFamily = (typeof FONT_FAMILIES)[number]

export interface TextAnnotation extends AnnotationBase {
  type: 'text'
  text: string
  fontSize: number
  color: string
  bold?: boolean
  italic?: boolean
  fontFamily?: FontFamily
  underline?: boolean
  strikethrough?: boolean
  align?: 'left' | 'center' | 'right'
  /** Opaque cover painted behind replacement text, matched from the source page. */
  background?: string
  /** Source PDF.js text-item index when this annotation replaces existing page text. */
  sourceItemIndex?: number
}

export interface HighlightAnnotation extends AnnotationBase {
  type: 'highlight'
  color: string
}

export interface RectAnnotation extends AnnotationBase {
  type: 'rect'
  strokeColor: string
  fillColor?: string | null
  strokeWidth: number
}

export interface InkAnnotation extends AnnotationBase {
  type: 'ink'
  /** Absolute points in the same displayed page coordinates as x/y. */
  points: Array<[number, number]>
  color: string
  strokeWidth: number
}

export interface ImageAnnotation extends AnnotationBase {
  type: 'image'
  sourceId: string
}

export type Annotation =
  | TextAnnotation
  | HighlightAnnotation
  | RectAnnotation
  | InkAnnotation
  | ImageAnnotation
  | StrikeAnnotation
  | UnderlineAnnotation
  | NoteAnnotation
  | RedactAnnotation

/** A horizontal rule drawn through the vertical centre of its box. */
export interface StrikeAnnotation extends AnnotationBase {
  type: 'strike'
  color: string
  strokeWidth: number
}

/** A horizontal rule drawn along the bottom of its box. */
export interface UnderlineAnnotation extends AnnotationBase {
  type: 'underline'
  color: string
  strokeWidth: number
}

/** A sticky note shown as a small icon; exported as a PDF text annotation. */
export interface NoteAnnotation extends AnnotationBase {
  type: 'note'
  text: string
  color: string
}

/** Marks content for removal. Applying redactions flattens the page and removes the content. */
export interface RedactAnnotation extends AnnotationBase {
  type: 'redact'
  fillColor: string
}

/** One recognized word in displayed page points (origin top-left). */
export interface OcrWord {
  text: string
  x: number
  y: number
  width: number
  height: number
  /** Tesseract confidence from 0 to 100. */
  confidence: number
  /** Zero-based OCR line index, used to rebuild editable lines from words. */
  line?: number
}

/** The OCR text layer of one page. */
export interface OcrPage {
  pageId: string
  language: string
  words: OcrWord[]
  createdAt: string
}

export type FormFieldType = 'text' | 'checkbox' | 'radio' | 'select' | 'signature' | 'unknown'

/** A fillable AcroForm field of one source PDF, positioned in displayed page points. */
export interface FormField {
  name: string
  type: FormFieldType
  sourceId: string
  /** First project page that shows this field; null when no page uses it. */
  pageId: string | null
  rect: { x: number; y: number; width: number; height: number } | null
  options: string[]
  /** Text value, checkbox "true"/"false", radio/dropdown option name, or null when untouched. */
  value: string | null
  readOnly: boolean
  required: boolean
  multiline?: boolean
  maxLength?: number
}

export type AnnotationType = Annotation['type']

export interface ProjectMeta {
  title?: string
  author?: string
  subject?: string
  keywords?: string
}

export interface Project {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  revision: number
  sources: SourceInfo[]
  pages: PageInfo[]
  annotations: Annotation[]
  meta: ProjectMeta
  ocr?: OcrPage[]
  form?: FormField[]
}

/** The mutable part of a project, as saved by the editor and mutated by agent tools. */
export interface ProjectDraft {
  name: string
  sources: SourceInfo[]
  pages: PageInfo[]
  annotations: Annotation[]
  meta: ProjectMeta
  ocr?: OcrPage[]
  form?: FormField[]
}

export interface ProjectSummary {
  id: string
  name: string
  createdAt: string
  updatedAt: string
  revision: number
  pageCount: number
  annotationCount: number
  sourceCount: number
  bytes: number
  thumbnailPageId: string | null
}

export interface RenderedPage {
  id: string
  sourceId: string | null
  sourcePageIndex: number
  rotation: PageRotation
  width: number
  height: number
  displayWidth: number
  displayHeight: number
  annotationCount: number
}

export interface ImageDimensions {
  width: number
  height: number
}

export const A4_WIDTH = 595.28
export const A4_HEIGHT = 841.89
export const ALLOWED_ROTATIONS: readonly PageRotation[] = [0, 90, 180, 270]
export const MAX_PDF_BYTES = 128 * 1024 * 1024
export const MAX_PROJECT_JSON_BYTES = 8 * 1024 * 1024
export const MAX_PAGES = 500
export const MAX_ANNOTATIONS = 5000
export const MAX_INK_POINTS = 20000
