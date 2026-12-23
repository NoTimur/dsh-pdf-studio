/** Shared contracts for the OCR, form, and search side panels. */
import type { PdfStudioTranslate } from '../locales'
import type { PDFDocumentProxy } from '../pdf'
import type { Project } from '../../shared/types'

export interface SearchHighlight {
  pageId: string
  rects: Array<{ x: number; y: number; width: number; height: number }>
}

interface PanelBase {
  t: PdfStudioTranslate
  project: Project
  onClose: () => void
}

export interface OcrPanelProps extends PanelBase {
  selectedPageId: string | null
  onRunOcr: (
    options: { pageIds: string[]; language: string },
    onProgress: (current: number, total: number) => void,
  ) => Promise<void>
  onClearOcr: (pageIds?: string[]) => Promise<void>
}

export interface FormPanelProps extends PanelBase {
  selectedPageId: string | null
  onSelectPage: (pageId: string) => void
  onChangeField: (name: string, value: string | null) => void
  onRefresh: () => Promise<void>
}

export interface SearchPanelProps extends PanelBase {
  selectedPageId: string | null
  pageIds: readonly string[]
  previewDoc: PDFDocumentProxy | null
  onSelectPage: (pageId: string) => void
  onHighlight: (highlight: SearchHighlight | null) => void
}
