/** Full-document text search over the base preview, including invisible OCR text. */
import { useEffect, useState } from 'react'
import { collectExistingTextRuns } from '../existing-text'
import { IconClose, IconSearch } from '../icons'
import { localizedError } from '../ui'
import type { PDFDocumentProxy } from '../pdf'
import type { SearchPanelProps } from './types'

interface SearchMatch {
  pageId: string
  pageIndex: number
  rect: { x: number; y: number; width: number; height: number }
  snippet: string
}

async function findMatches(document: PDFDocumentProxy, pageIds: readonly string[], rawQuery: string): Promise<SearchMatch[]> {
  const needle = rawQuery.trim().toLocaleLowerCase()
  if (needle === '') return []
  const matches: SearchMatch[] = []
  const limit = Math.min(document.numPages, pageIds.length)
  for (let pageIndex = 0; pageIndex < limit; pageIndex += 1) {
    const pageId = pageIds[pageIndex]
    if (pageId === undefined) continue
    const page = await document.getPage(pageIndex + 1)
    const content = await page.getTextContent()
    const viewport = page.getViewport({ scale: 1 })
    const runs = collectExistingTextRuns(content, viewport)
    if (runs.length === 0) continue
    let text = ''
    const ranges = runs.map(run => {
      if (text !== '') text += ' '
      const start = text.length
      text += run.text
      return { start, end: text.length, run }
    })
    const haystack = text.toLocaleLowerCase()
    let cursor = 0
    while (cursor < haystack.length) {
      const at = haystack.indexOf(needle, cursor)
      if (at === -1) break
      const end = at + needle.length
      const overlapping = ranges.filter(range => range.start < end && range.end > at)
      if (overlapping.length > 0) {
        const x = Math.min(...overlapping.map(range => range.run.x))
        const right = Math.max(...overlapping.map(range => range.run.x + range.run.width))
        const top = Math.min(...overlapping.map(range => range.run.baseline - range.run.fontSize * 1.06))
        const bottom = Math.max(...overlapping.map(range => range.run.baseline + range.run.fontSize * 0.32))
        matches.push({
          pageId,
          pageIndex,
          rect: { x, y: top, width: Math.max(1, right - x), height: Math.max(1, bottom - top) },
          snippet: text.slice(Math.max(0, at - 38), Math.min(text.length, end + 38)),
        })
        if (matches.length >= 250) return matches
      }
      cursor = Math.max(at + 1, end)
    }
  }
  return matches
}

export function SearchPanel({ t, pageIds, previewDoc, onSelectPage, onHighlight, onClose }: SearchPanelProps) {
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<SearchMatch[]>([])
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const trimmed = query.trim()
    onHighlight(null)
    if (trimmed === '' || previewDoc === null) {
      setMatches([])
      setSearched('')
      setSearching(false)
      setError(null)
      return
    }
    let cancelled = false
    setSearching(true)
    setError(null)
    setSearched(trimmed)
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const result = await findMatches(previewDoc, pageIds, trimmed)
          if (!cancelled) setMatches(result)
        } catch (caught) {
          if (!cancelled) setError(localizedError(t, caught))
        } finally {
          if (!cancelled) setSearching(false)
        }
      })()
    }, 260)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [onHighlight, pageIds, previewDoc, query, t])

  const clear = (): void => {
    setQuery('')
    setMatches([])
    setSearched('')
    onHighlight(null)
  }

  return (
    <>
      <header className="pdfs-sidebar-head">
        <div className="pdfs-sidebar-title">
          <IconSearch size={17} />
          <h2>{t('search.title')}</h2>
        </div>
        <button type="button" className="pdfs-icon-btn" onClick={onClose} aria-label={t('action.close')} title={t('action.close')}>
          <IconClose size={16} />
        </button>
      </header>
      <div className="pdfs-inspector-scroll">
        <section className="pdfs-panel-section" aria-label={t('search.title')}>
          <div className="pdfs-search-input-row">
            <IconSearch size={15} />
            <input
              type="search"
              className="pdfs-search-input"
              value={query}
              placeholder={t('search.placeholder')}
              aria-label={t('search.placeholder')}
              autoFocus
              onChange={event => { setQuery(event.target.value) }}
            />
            {query !== '' && (
              <button type="button" className="pdfs-icon-btn" onClick={clear} aria-label={t('search.clear')} title={t('search.clear')}>
                <IconClose size={14} />
              </button>
            )}
          </div>
          {searching && <p className="pdfs-hint" role="status">{t('search.running')}</p>}
          {error !== null && <p className="pdfs-panel-error" role="alert">{error}</p>}
          {!searching && error === null && searched === '' && <p className="pdfs-hint">{t('search.empty')}</p>}
          {!searching && error === null && searched !== '' && matches.length === 0 && (
            <p className="pdfs-hint">{t('search.noResults', { query: searched })}</p>
          )}
          {!searching && error === null && matches.length > 0 && (
            <p className="pdfs-hint">{t('search.results', { count: matches.length })}</p>
          )}
        </section>
        {matches.length > 0 && (
          <section className="pdfs-panel-section" aria-label={t('search.title')}>
            <ul className="pdfs-list">
              {matches.map((match, index) => (
                <li key={`${match.pageId}:${match.pageIndex}:${index}`}>
                  <button
                    type="button"
                    className="pdfs-search-result"
                    onClick={() => {
                      onSelectPage(match.pageId)
                      onHighlight({ pageId: match.pageId, rects: [match.rect] })
                    }}
                    aria-label={t('search.resultAria', { number: match.pageIndex + 1, snippet: match.snippet })}
                  >
                    <span className="pdfs-search-page">{t('forms.page', { number: match.pageIndex + 1 })}</span>
                    <span className="pdfs-search-snippet">{match.snippet}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  )
}
