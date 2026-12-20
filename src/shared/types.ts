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

export interface TextAnnotation extends AnnotationBase {
  type: 'text'
  text: string
  fontSize: number
  color: string
  bold?: boolean
  italic?: boolean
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
}

/** The mutable part of a project, as saved by the editor and mutated by agent tools. */
export interface ProjectDraft {
  name: string
  sources: SourceInfo[]
  pages: PageInfo[]
  annotations: Annotation[]
  meta: ProjectMeta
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
