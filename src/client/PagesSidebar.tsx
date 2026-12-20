/** Pages rail: thumbnails, lazy rendering, drag-to-reorder, and page insertion actions. */
import { useMemo, useState, type DragEvent } from 'react'
import { IconClose, IconPlus, IconUpload } from './icons'
import type { PdfStudioTranslate } from './locales'
import type { PDFDocumentProxy } from './pdf'
import { PageThumbnail } from './Preview'
import { Spinner } from './ui'
import { pageDisplaySize } from '../shared/model'
import type { PageInfo } from '../shared/types'

interface PagesSidebarProps {
  t: PdfStudioTranslate
  pages: PageInfo[]
  selectedPageId: string | null
  previewDoc: PDFDocumentProxy | null
  importing: boolean
  onSelectPage: (pageId: string) => void
  onImportClick: () => void
  onAddBlank: () => void
  onMovePage: (pageId: string, toIndex: number) => void
  onClose: () => void
}

export function PagesSidebar({
  t,
  pages,
  selectedPageId,
  previewDoc,
  importing,
  onSelectPage,
  onImportClick,
  onAddBlank,
  onMovePage,
  onClose,
}: PagesSidebarProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<{ id: string; after: boolean } | null>(null)
  const counts = useMemo(() => pages.map(page => page.id), [pages])

  const finishDrag = (): void => {
    setDraggingId(null)
    setDropTarget(null)
  }

  const dropOn = (targetId: string, after: boolean): void => {
    if (draggingId === null || draggingId === targetId) {
      finishDrag()
      return
    }
    const remaining = counts.filter(id => id !== draggingId)
    const targetIndex = remaining.indexOf(targetId)
    if (targetIndex < 0) {
      finishDrag()
      return
    }
    const finalIndex = targetIndex + (after ? 1 : 0)
    onMovePage(draggingId, finalIndex)
    finishDrag()
  }

  return (
    <>
      <header className="pdfs-sidebar-head">
        <div className="pdfs-sidebar-title">
          <h2>{t('pages.title')}</h2>
          <span className="pdfs-count-pill">{pages.length}</span>
        </div>
        <button type="button" className="pdfs-icon-btn" onClick={onClose} aria-label={t('pages.close')} title={t('pages.close')}>
          <IconClose size={16} />
        </button>
      </header>
      <div className="pdfs-pages-actions">
        <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" onClick={onAddBlank}>
          <IconPlus size={15} />{t('pages.addBlank')}
        </button>
        <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" onClick={onImportClick} disabled={importing}>
          {importing ? <Spinner size={14} /> : <IconUpload size={15} />}
          {importing ? t('editor.importing') : t('pages.import')}
        </button>
      </div>
      {pages.length === 0 ? (
        <p className="pdfs-sidebar-empty">{t('editor.noPagesBody')}</p>
      ) : (
        <ol className="pdfs-thumb-list">
          {pages.map((page, index) => {
            const display = pageDisplaySize(page)
            const selected = page.id === selectedPageId
            const drop = dropTarget?.id === page.id ? (dropTarget.after ? ' pdfs-drop-after' : ' pdfs-drop-before') : ''
            return (
              <li
                key={page.id}
                className={`pdfs-thumb-item${selected ? ' is-selected' : ''}${draggingId === page.id ? ' is-dragging' : ''}${drop}`}
                draggable
                title={t('pages.dragHint')}
                onDragStart={(event: DragEvent<HTMLLIElement>) => {
                  setDraggingId(page.id)
                  event.dataTransfer.effectAllowed = 'move'
                  event.dataTransfer.setData('text/plain', page.id)
                }}
                onDragEnd={finishDrag}
                onDragOver={(event: DragEvent<HTMLLIElement>) => {
                  if (draggingId === null || draggingId === page.id) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  const rect = event.currentTarget.getBoundingClientRect()
                  const after = event.clientY > rect.top + rect.height / 2
                  if (dropTarget?.id !== page.id || dropTarget.after !== after) setDropTarget({ id: page.id, after })
                }}
                onDragLeave={(event: DragEvent<HTMLLIElement>) => {
                  if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
                  if (dropTarget?.id === page.id) setDropTarget(null)
                }}
                onDrop={(event: DragEvent<HTMLLIElement>) => {
                  event.preventDefault()
                  dropOn(page.id, dropTarget?.id === page.id ? dropTarget.after : false)
                }}
              >
                <button
                  type="button"
                  className="pdfs-thumb"
                  aria-label={t('pages.pageNumberAria', { number: index + 1 })}
                  aria-current={selected ? 'page' : undefined}
                  onClick={() => { onSelectPage(page.id) }}
                >
                  <span className="pdfs-thumb-frame">
                    <PageThumbnail
                      doc={previewDoc}
                      pageNumber={index + 1}
                      width={128}
                      ratio={display.width / display.height}
                    />
                  </span>
                  <span className="pdfs-thumb-num">{index + 1}</span>
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
