/** Project library view: open a PDF, start blank, search, and delete projects. */
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import {
  createProject,
  deleteProject,
  getProject,
  listProjects,
  uploadSource,
  PdfStudioApiError,
} from './api'
import {
  EmptyDeskIllustration,
  IconFile,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconUpload,
  StudioGlyph,
} from './icons'
import type { PdfStudioLocaleKey, PdfStudioTranslate } from './locales'
import type { Project, ProjectSummary } from '../shared/types'
import { Dialog, formatDate, localizedError, Spinner, ToastView, useToast } from './ui'

interface LibraryProps {
  t: PdfStudioTranslate
  onOpenProject: (project: Project) => void
}

type Busy =
  | { kind: 'file' | 'blank' | 'open' | 'delete'; label: string; projectId?: string }
  | null

function baseName(fileName: string): string {
  const withoutExtension = fileName.replace(/\.pdf$/i, '').trim()
  return (withoutExtension || 'Untitled PDF').slice(0, 160)
}

function accentFor(name: string): number {
  let hash = 0
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0
  return hash % 4
}

function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

export function PdfLibrary({ t, onOpenProject }: LibraryProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [query, setQuery] = useState('')
  const [dragging, setDragging] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<ProjectSummary | null>(null)
  const dragDepth = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const { toast, showToast, dismissToast } = useToast()
  const active = useRef(true)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (signal === undefined) setStatus(current => current === 'ready' ? 'ready' : 'loading')
    try {
      const next = await listProjects(signal)
      if (!active.current) return
      setProjects(next)
      setStatus('ready')
      setLoadError(null)
    } catch (error) {
      if (signal?.aborted === true) return
      if (!active.current) return
      setStatus('error')
      setLoadError(localizedError(t, error))
    }
  }, [t])

  useEffect(() => {
    const controller = new AbortController()
    void refresh(controller.signal)
    return () => { controller.abort() }
  }, [refresh])

  const openFile = useCallback(async (file: File) => {
    if (busy !== null) return
    if (!isPdfFile(file)) {
      showToast(t('library.fileRejected'), 'error')
      return
    }
    setBusy({ kind: 'file', label: t('library.importing') })
    let createdId: string | null = null
    try {
      const created = await createProject(baseName(file.name), false)
      createdId = created.project.id
      const uploaded = await uploadSource(created.project.id, file, true)
      if (uploaded.project === undefined) throw new PdfStudioApiError('The imported PDF did not return a project.', 500, 'INTERNAL')
      if (!active.current) return
      setBusy(null)
      onOpenProject(uploaded.project)
    } catch (error) {
      if (createdId !== null) await deleteProject(createdId).catch(() => undefined)
      if (!active.current) return
      setBusy(null)
      if (error instanceof PdfStudioApiError) {
        const key = `error.${error.code}` as PdfStudioLocaleKey
        const translated = t(key)
        showToast(translated === key ? t('error.importFailed', { message: error.message }) : translated, 'error')
      } else {
        showToast(t('error.importFailed', { message: localizedError(t, error) }), 'error')
      }
    }
  }, [busy, onOpenProject, showToast, t])

  const createBlank = useCallback(async () => {
    if (busy !== null) return
    setBusy({ kind: 'blank', label: t('library.creating') })
    try {
      const created = await createProject(t('library.untitled'), true)
      if (!active.current) return
      setBusy(null)
      onOpenProject(created.project)
    } catch (error) {
      if (!active.current) return
      setBusy(null)
      showToast(localizedError(t, error), 'error')
    }
  }, [busy, onOpenProject, showToast, t])

  const openExisting = useCallback(async (project: ProjectSummary) => {
    if (busy !== null) return
    setBusy({ kind: 'open', label: t('library.importing'), projectId: project.id })
    try {
      const result = await getProject(project.id)
      if (!active.current) return
      setBusy(null)
      onOpenProject(result.project)
    } catch (error) {
      if (!active.current) return
      setBusy(null)
      showToast(localizedError(t, error), 'error')
    }
  }, [busy, onOpenProject, showToast, t])

  const confirmDelete = useCallback(async () => {
    if (deleteTarget === null || busy !== null) return
    const target = deleteTarget
    setBusy({ kind: 'delete', label: t('library.deleting'), projectId: target.id })
    try {
      await deleteProject(target.id)
      if (!active.current) return
      setProjects(current => current.filter(project => project.id !== target.id))
      setDeleteTarget(null)
      showToast(t('library.projectDeleted'), 'info')
    } catch (error) {
      if (!active.current) return
      showToast(localizedError(t, error), 'error')
    } finally {
      if (active.current) setBusy(null)
    }
  }, [busy, deleteTarget, showToast, t])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    return normalized === '' ? projects : projects.filter(project => project.name.toLowerCase().includes(normalized))
  }, [projects, query])

  const pickFile = useCallback(() => { fileInput.current?.click() }, [])

  const onFileInput = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file !== undefined) void openFile(file)
  }, [openFile])

  const hasFiles = (event: DragEvent<HTMLDivElement>): boolean => Array.from(event.dataTransfer.types).includes('Files')

  const onDragEnter = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    if (busy !== null) return
    dragDepth.current += 1
    setDragging(true)
  }, [busy])

  const onDragOver = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    if (busy === null) event.dataTransfer.dropEffect = 'copy'
  }, [busy])

  const onDragLeave = useCallback((event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }, [])

  const onDrop = useCallback((event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (busy !== null) return
    const files = Array.from(event.dataTransfer.files)
    const pdf = files.find(isPdfFile)
    if (pdf === undefined) {
      if (files.length > 0) showToast(t('library.fileRejected'), 'error')
      return
    }
    void openFile(pdf)
  }, [busy, openFile, showToast, t])

  const fileBusy = busy?.kind === 'file' || busy?.kind === 'blank'
  const bodyBusy = busy !== null

  return (
    <div
      className="pdfs-page pdfs-library-page"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <header className="pdfs-library-head">
        <div className="pdfs-brand-block">
          <span className="pdfs-brand-mark"><StudioGlyph size={23} /></span>
          <div className="pdfs-brand-copy">
            <h1>{t('library.title')}</h1>
            <p>{t('library.subtitle')}</p>
          </div>
        </div>
        <div className="pdfs-library-actions">
          <span className="pdfs-local-badge"><span className="pdfs-local-dot" aria-hidden="true" />{t('library.localBadge')}</span>
          <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={() => { void createBlank() }} disabled={bodyBusy}>
            {busy?.kind === 'blank' ? <Spinner size={15} /> : <IconFile size={16} />}
            <span>{busy?.kind === 'blank' ? t('library.creating') : t('library.blankPdf')}</span>
          </button>
          <button type="button" className="pdfs-btn pdfs-btn-primary" onClick={pickFile} disabled={bodyBusy}>
            {fileBusy && busy?.kind === 'file' ? <Spinner size={15} /> : <IconUpload size={16} />}
            <span>{fileBusy && busy?.kind === 'file' ? t('library.importing') : t('library.openPdf')}</span>
          </button>
        </div>
      </header>
      <input ref={fileInput} className="pdfs-visually-hidden" type="file" accept="application/pdf,.pdf" onChange={onFileInput} tabIndex={-1} aria-hidden="true" />

      <main className="pdfs-library-body">
        {status === 'loading' && (
          <div className="pdfs-card-grid" role="status" aria-label={t('library.loading')} aria-busy="true">
            {[0, 1, 2].map(index => (
              <div key={index} className="pdfs-card pdfs-card-skeleton">
                <div className="pdfs-skeleton pdfs-skeleton-cover" />
                <div className="pdfs-skeleton-body">
                  <div className="pdfs-skeleton pdfs-skeleton-line" />
                  <div className="pdfs-skeleton pdfs-skeleton-line pdfs-skeleton-line-short" />
                </div>
              </div>
            ))}
          </div>
        )}

        {status === 'error' && (
          <section className="pdfs-state-card" role="alert">
            <IconRefresh size={28} />
            <h2>{t('library.loadError')}</h2>
            <p>{loadError ?? t('error.default')}</p>
            <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={() => { void refresh() }}>
              <IconRefresh size={16} />{t('action.retry')}
            </button>
          </section>
        )}

        {status === 'ready' && projects.length === 0 && (
          <section className="pdfs-empty">
            <EmptyDeskIllustration className="pdfs-empty-art" />
            <div className="pdfs-empty-copy">
              <h2>{t('library.emptyTitle')}</h2>
              <p>{t('library.emptyBody')}</p>
            </div>
            <div className="pdfs-empty-actions">
              <button type="button" className="pdfs-btn pdfs-btn-primary pdfs-btn-large" onClick={pickFile} disabled={bodyBusy}>
                <IconUpload size={18} />{t('library.emptyAction')}
              </button>
              <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => { void createBlank() }} disabled={bodyBusy}>
                <IconPlus size={16} />{t('library.emptyBlank')}
              </button>
            </div>
            <div className="pdfs-empty-drop">
              <IconUpload size={16} />
              <span>{t('library.dropTitle')}</span>
              <span className="pdfs-muted">{t('library.dropHint')}</span>
            </div>
          </section>
        )}

        {status === 'ready' && projects.length > 0 && (
          <>
            <div className="pdfs-library-tools">
              <div className="pdfs-library-tools-label">
                <h2>{t('library.allProjects')}</h2>
                <span className="pdfs-count-pill">{projects.length}</span>
              </div>
              {projects.length > 3 && (
                <label className="pdfs-search">
                  <IconSearch size={16} />
                  <input
                    type="search"
                    value={query}
                    placeholder={t('library.searchPlaceholder')}
                    aria-label={t('library.searchPlaceholder')}
                    onChange={event => { setQuery(event.target.value) }}
                  />
                </label>
              )}
              <button type="button" className="pdfs-icon-btn" aria-label={t('library.refresh')} title={t('library.refresh')}
                onClick={() => { void refresh() }} disabled={bodyBusy}>
                <IconRefresh size={17} />
              </button>
            </div>
            {filtered.length === 0 ? (
              <p className="pdfs-no-results">{t('library.noResults')}</p>
            ) : (
              <div className="pdfs-card-grid">
                {filtered.map(project => {
                  const isOpening = busy?.kind === 'open' && busy.projectId === project.id
                  const isDeleting = busy?.kind === 'delete' && busy.projectId === project.id
                  return (
                    <article key={project.id} className="pdfs-card" data-accent={accentFor(project.name)}>
                      <button type="button" className="pdfs-card-open" onClick={() => { void openExisting(project) }}
                        disabled={bodyBusy} aria-label={project.name}>
                        <span className="pdfs-card-cover" aria-hidden="true">
                          <span className="pdfs-card-sheet">
                            <span className="pdfs-card-fold" />
                            <IconFile size={30} />
                            <span className="pdfs-card-lines"><i /><i /><i /><i /></span>
                          </span>
                          <span className="pdfs-card-pages">{t('library.pagesLabel')}: {project.pageCount}</span>
                        </span>
                        <span className="pdfs-card-info">
                          <span className="pdfs-card-name" title={project.name}>{project.name}</span>
                          <span className="pdfs-card-meta">
                            <span>{t('library.pagesLabel')}: {project.pageCount}</span>
                            <span className="pdfs-meta-dot" aria-hidden="true" />
                            <span>{t('library.annotationsLabel')}: {project.annotationCount}</span>
                          </span>
                          <span className="pdfs-card-date">{t('library.updatedLabel', { date: formatDate(project.updatedAt) })}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className="pdfs-card-delete pdfs-icon-btn"
                        aria-label={t('library.deleteAria', { name: project.name })}
                        title={t('library.deleteAria', { name: project.name })}
                        onClick={(event) => {
                          event.stopPropagation()
                          if (!bodyBusy) setDeleteTarget(project)
                        }}
                        disabled={bodyBusy}
                      >
                        <IconTrash size={16} />
                      </button>
                      {(isOpening || isDeleting) && (
                        <span className="pdfs-card-busy" role="status" aria-live="polite">
                          <Spinner size={20} label={busy?.label} />
                        </span>
                      )}
                    </article>
                  )
                })}
              </div>
            )}
          </>
        )}
      </main>

      {dragging && (
        <div className="pdfs-drop-overlay" aria-hidden="true">
          <div className="pdfs-drop-card">
            <span className="pdfs-drop-icon"><IconUpload size={30} /></span>
            <strong>{t('library.dropTitle')}</strong>
            <span>{t('library.dropOverlay')}</span>
            <small>{t('library.dropHint')}</small>
          </div>
        </div>
      )}

      <Dialog
        open={deleteTarget !== null}
        title={t('details.deleteTitle')}
        onClose={() => { if (busy === null) setDeleteTarget(null) }}
        closeLabel={t('action.close')}
        size="small"
        footer={(
          <>
            <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => setDeleteTarget(null)} disabled={busy !== null}>{t('action.cancel')}</button>
            <button type="button" className="pdfs-btn pdfs-btn-danger" onClick={() => { void confirmDelete() }} disabled={busy !== null}>
              {busy?.kind === 'delete' ? <Spinner size={15} /> : <IconTrash size={16} />}
              {t('details.deleteConfirm')}
            </button>
          </>
        )}
      >
        <p>{t('details.deleteBody', { name: deleteTarget?.name ?? '' })}</p>
      </Dialog>

      <ToastView toast={toast} onDismiss={dismissToast} dismissLabel={t('toast.dismiss')} />
    </div>
  )
}
