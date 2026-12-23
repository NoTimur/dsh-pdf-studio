/** Local OCR controls: choose a language, recognize pages, inspect and remove text layers. */
import { useState } from 'react'
import { IconClose, IconOcr, IconTrash } from '../icons'
import { localizedError } from '../ui'
import type { OcrPanelProps } from './types'

const OCR_LANGUAGES = ['eng', 'rus', 'eng+rus'] as const

export function OcrPanel({ t, project, selectedPageId, onRunOcr, onClearOcr, onClose }: OcrPanelProps) {
  const [language, setLanguage] = useState<string>('eng')
  const [pending, setPending] = useState(false)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const pages = project.pages
  const ocrByPage = new Map((project.ocr ?? []).map(entry => [entry.pageId, entry]))
  const recognized = pages.flatMap((page, index) => {
    const entry = ocrByPage.get(page.id)
    return entry === undefined ? [] : [{ page, index, entry }]
  })

  const run = async (pageIds: string[]): Promise<void> => {
    if (pending || pageIds.length === 0) return
    setPending(true)
    setError(null)
    setProgress(null)
    try {
      await onRunOcr({ pageIds, language }, (current, total) => {
        setProgress(t('ocr.running', { current, total }))
      })
    } catch (caught) {
      setError(t('ocr.failed', { message: localizedError(t, caught) }))
    } finally {
      setPending(false)
      setProgress(null)
    }
  }

  const clear = async (pageIds?: string[]): Promise<void> => {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      await onClearOcr(pageIds)
    } catch (caught) {
      setError(t('ocr.failed', { message: localizedError(t, caught) }))
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <header className="pdfs-sidebar-head">
        <div className="pdfs-sidebar-title">
          <IconOcr size={17} />
          <h2>{t('ocr.title')}</h2>
        </div>
        <button type="button" className="pdfs-icon-btn" onClick={onClose} aria-label={t('action.close')} title={t('action.close')}>
          <IconClose size={16} />
        </button>
      </header>
      <div className="pdfs-inspector-scroll">
        <section className="pdfs-panel-section" aria-label={t('ocr.title')}>
          <p className="pdfs-hint">{t('ocr.description')}</p>
          <label className="pdfs-field">
            <span className="pdfs-field-label">{t('ocr.language')}</span>
            <div className="pdfs-field-control">
              <select className="pdfs-select" value={language} onChange={event => { setLanguage(event.target.value) }} disabled={pending}>
                {OCR_LANGUAGES.map(id => <option key={id} value={id}>{t(`ocr.lang.${id}` as 'ocr.lang.eng')}</option>)}
              </select>
            </div>
          </label>
          <div className="pdfs-panel-actions">
            <button type="button" className="pdfs-btn pdfs-btn-primary pdfs-btn-small" disabled={pending || selectedPageId === null}
              onClick={() => { if (selectedPageId !== null) void run([selectedPageId]) }}>
              {t('ocr.current')}
            </button>
            <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" disabled={pending || pages.length === 0}
              onClick={() => { void run(pages.map(page => page.id)) }}>
              {t('ocr.all')}
            </button>
          </div>
          {progress !== null && <p className="pdfs-hint" role="status">{progress}</p>}
          {error !== null && <p className="pdfs-panel-error" role="alert">{error}</p>}
          <p className="pdfs-hint">{t('ocr.tip')}</p>
        </section>

        <section className="pdfs-panel-section" aria-label={t('ocr.title')}>
          {recognized.length > 0 && <p className="pdfs-hint">{t('ocr.editTip')}</p>}
          {recognized.length === 0
            ? <p className="pdfs-hint">{t('ocr.none')}</p>
            : (
                <>
                  <ul className="pdfs-list">
                    {recognized.map(({ page, index, entry }) => (
                      <li key={entry.pageId} className="pdfs-list-row">
                        <div className="pdfs-list-copy">
                          <strong>{t('ocr.pageStatus', {
                            number: index + 1,
                            words: entry.words.length,
                            language: t(`ocr.lang.${entry.language}` as 'ocr.lang.eng'),
                          })}</strong>
                        </div>
                        <button type="button" className="pdfs-icon-btn" aria-label={t('ocr.remove')} title={t('ocr.remove')}
                          disabled={pending} onClick={() => { void clear([entry.pageId]) }}>
                          <IconTrash size={15} />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small pdfs-btn-full" disabled={pending}
                    onClick={() => { void clear() }}>
                    {t('ocr.remove')}
                  </button>
                </>
              )}
        </section>
      </div>
    </>
  )
}
