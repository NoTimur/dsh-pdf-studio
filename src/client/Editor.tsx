/** PDF Studio workspace: project loading, history, autosave, preview orchestration, and the editor shell. */
import {
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
  type ComponentType,
} from 'react'
import {
  PdfStudioApiError,
  applyRedactions as applyRedactionsApi,
  clearOcr as clearOcrApi,
  deleteProject,
  downloadBlob,
  fetchBasePreview,
  fetchExport,
  getProject,
  refreshFormFields as refreshFormFieldsApi,
  runOcr as runOcrApi,
  saveProject as saveProjectApi,
  uploadSource,
} from './api'
import { AnnotationLayer } from './AnnotationLayer'
import { DetailsDialog } from './DetailsDialog'
import {
  DEFAULT_TOOL_DEFAULTS,
  FONT_FAMILY_CSS,
  type Point,
  type Rect,
  type Tool,
  type ToolDefaults,
} from './editor-types'
import {
  IconAlert,
  IconBack,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconCursor,
  IconDownload,
  IconForm,
  IconHighlight,
  IconImage,
  IconInfo,
  IconInk,
  IconInspector,
  IconNote,
  IconOcr,
  IconPages,
  IconPlus,
  IconRect,
  IconRedo,
  IconRedact,
  IconSearch,
  IconStrike,
  IconText,
  IconTextEdit,
  IconTrash,
  IconUndo,
  IconUnderline,
  IconUpload,
  StudioGlyph,
  type IconProps,
} from './icons'
import { Inspector } from './Inspector'
import { FormPanel } from './panels/FormPanel'
import { OcrPanel } from './panels/OcrPanel'
import { SearchPanel } from './panels/SearchPanel'
import type { SearchHighlight } from './panels/types'
import { PagesSidebar } from './PagesSidebar'
import { collectExistingTextRuns, detectTextColors, type ExistingTextRun, type SampledTextColors } from './existing-text'
import type { PdfStudioLocaleKey, PdfStudioTranslate } from './locales'
import { useElementWidth, usePdfPageRender } from './Preview'
import { createLoadingTask, type PDFDocumentLoadingTask, type PDFDocumentProxy } from './pdf'
import { Dialog, Spinner, ToastView, localizedError, useToast } from './ui'
import {
  addAnnotation as addAnnotationToProject,
  appendFormFields,
  appendSourcePages,
  deletePages as deletePagesFromProject,
  draftOf,
  duplicatePage as duplicatePageInProject,
  estimateTextBoxHeight,
  insertBlankPage,
  movePage as movePageInProject,
  newId,
  pageDisplaySize,
  removeAnnotations as removeAnnotationsFromProject,
  rotatePage as rotatePageInProject,
  setFormFieldValue,
  setMetadata as setMetadataInProject,
  translateAnnotation,
  updateAnnotation as replaceAnnotation,
} from '../shared/model'
import type {
  Annotation,
  HighlightAnnotation,
  ImageAnnotation,
  InkAnnotation,
  NoteAnnotation,
  FontFamily,
  PageInfo,
  Project,
  ProjectMeta,
  RectAnnotation,
  RedactAnnotation,
  StrikeAnnotation,
  TextAnnotation,
  UnderlineAnnotation,
} from '../shared/types'
import type { ProjectDraft } from '../shared/types'
import { MAX_ANNOTATIONS, MAX_PAGES } from '../shared/types'

const SAVE_DELAY_MS = 650
const MAX_HISTORY = 50

interface CachedDraft {
  draft: ProjectDraft
  revision: number
}

/** Best-effort recovery for edits that could not be persisted before a panel switch. */
const cachedDrafts = new Map<string, CachedDraft>()

const TOOL_DEFS: ReadonlyArray<{
  id: Tool
  label: PdfStudioLocaleKey
  hint: PdfStudioLocaleKey
  Icon: ComponentType<IconProps>
  shortcut: string
}> = [
  { id: 'select', label: 'tool.select', hint: 'tool.selectHint', Icon: IconCursor, shortcut: 'V' },
  { id: 'text', label: 'tool.text', hint: 'tool.textHint', Icon: IconText, shortcut: 'T' },
  { id: 'edit-text', label: 'tool.editText', hint: 'tool.editTextHint', Icon: IconTextEdit, shortcut: 'E' },
  { id: 'highlight', label: 'tool.highlight', hint: 'tool.highlightHint', Icon: IconHighlight, shortcut: 'H' },
  { id: 'rect', label: 'tool.rect', hint: 'tool.rectHint', Icon: IconRect, shortcut: 'R' },
  { id: 'strike', label: 'tool.strike', hint: 'tool.strikeHint', Icon: IconStrike, shortcut: 'S' },
  { id: 'underline', label: 'tool.underline', hint: 'tool.underlineHint', Icon: IconUnderline, shortcut: 'U' },
  { id: 'ink', label: 'tool.ink', hint: 'tool.inkHint', Icon: IconInk, shortcut: 'P' },
  { id: 'image', label: 'tool.image', hint: 'tool.imageHint', Icon: IconImage, shortcut: 'I' },
  { id: 'note', label: 'tool.note', hint: 'tool.noteHint', Icon: IconNote, shortcut: 'N' },
  { id: 'redact', label: 'tool.redact', hint: 'tool.redactHint', Icon: IconRedact, shortcut: 'X' },
]

let measureContext: CanvasRenderingContext2D | null | undefined

function measureCanvasText(text: string, fontSize: number, bold: boolean, italic = false, fontFamily: FontFamily = 'sans'): number | null {
  if (typeof document === 'undefined') return null
  if (measureContext === undefined) {
    const canvas = document.createElement('canvas')
    measureContext = canvas.getContext('2d')
  }
  if (measureContext === null) return null
  measureContext.font = `${italic ? 'italic ' : ''}${bold ? 700 : 400} ${fontSize}px ${FONT_FAMILY_CSS[fontFamily]}`
  const width = measureContext.measureText(text).width
  return Number.isFinite(width) ? width : null
}

/** Height of wrapped PDF Studio text, using the same word wrapping as the PDF exporter. */
function measureWrappedTextHeight(text: string, width: number, fontSize: number, bold: boolean, italic: boolean, fontFamily: FontFamily = 'sans'): number | null {
  const measure = (value: string): number | null => measureCanvasText(value, fontSize, bold, italic, fontFamily)
  if (measure('M') === null) return null
  let lines = 0
  for (const paragraph of text.split('\n')) {
    if (paragraph === '') {
      lines += 1
      continue
    }
    const words = paragraph.split(/\s+/).filter(Boolean)
    if (words.length === 0) {
      lines += 1
      continue
    }
    let current = ''
    const pushWord = (word: string): void => {
      const candidate = current === '' ? word : `${current} ${word}`
      const candidateWidth = measure(candidate)
      if (candidateWidth !== null && candidateWidth <= width) {
        current = candidate
        return
      }
      if (current !== '') lines += 1
      const wordWidth = measure(word)
      if (wordWidth !== null && wordWidth <= width) {
        current = word
        return
      }
      let fragment = ''
      for (const character of word) {
        const next = fragment + character
        const nextWidth = measure(next)
        if (fragment !== '' && nextWidth !== null && nextWidth > width) {
          lines += 1
          fragment = character
        } else {
          fragment = next
        }
      }
      current = fragment
    }
    for (const word of words) pushWord(word)
    if (current !== '' || words.length > 0) lines += 1
  }
  return Math.max(1, lines) * fontSize * 1.35 + 4
}

function sampleTextColorsFromCanvas(
  canvas: HTMLCanvasElement | null,
  display: { width: number; height: number },
  run: ExistingTextRun,
): SampledTextColors | null {
  if (canvas === null || display.width <= 0 || display.height <= 0) return null
  const scaleX = canvas.width / display.width
  const scaleY = canvas.height / display.height
  const top = run.baseline - run.fontSize * 1.06
  const left = Math.max(0, Math.floor(run.x * scaleX))
  const upper = Math.max(0, Math.floor(top * scaleY))
  const right = Math.min(canvas.width, Math.ceil((run.x + run.width) * scaleX))
  const lower = Math.min(canvas.height, Math.ceil((top + run.fontSize * 1.35 + 4) * scaleY))
  const width = right - left
  const height = lower - upper
  if (width < 1 || height < 1) return null
  try {
    const context = canvas.getContext('2d')
    if (context === null) return null
    const pixels = context.getImageData(left, upper, width, height).data
    return detectTextColors(pixels, width, height)
  } catch {
    return null
  }
}

type SaveState = 'saved' | 'pending' | 'saving' | 'error' | 'conflict'

interface DocState {
  project: Project
  past: Project[]
  future: Project[]
  dirty: boolean
  changeSeq: number
  ackTick: number
  saveState: SaveState
  saveError: string | null
  saveErrorCode: string | null
  lastCoalesce: { key: string; at: number } | null
}

type DocAction =
  | { type: 'commit'; project: Project | ProjectDraft; at: number; coalesce?: string }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'saveStart' }
  | { type: 'saveAck'; seq: number; revision: number; updatedAt: string }
  | { type: 'saveError'; message: string; code?: string }
  | { type: 'saveConflict' }
  | { type: 'reload'; project: Project }
  | { type: 'overwriteSaved'; seq: number; revision: number; updatedAt: string }

function initialDocState(project: Project): DocState {
  return {
    project,
    past: [],
    future: [],
    dirty: false,
    changeSeq: 0,
    ackTick: 0,
    saveState: 'saved',
    saveError: null,
    saveErrorCode: null,
    lastCoalesce: null,
  }
}

function initialEditorState(project: Project): DocState {
  const cached = cachedDrafts.get(project.id)
  if (cached === undefined) return initialDocState(project)
  return {
    ...initialDocState(project),
    project: { ...project, ...cached.draft, revision: cached.revision },
    dirty: true,
    saveState: 'pending',
  }
}

function editableState(current: Project, snapshot: Project): Project {
  return {
    ...current,
    name: snapshot.name,
    meta: snapshot.meta,
    sources: snapshot.sources,
    pages: snapshot.pages,
    annotations: snapshot.annotations,
    ocr: snapshot.ocr,
    form: snapshot.form,
  }
}

function docReducer(state: DocState, action: DocAction): DocState {
  switch (action.type) {
    case 'commit': {
      if (action.project === state.project) return state
      const coalesced = action.coalesce !== undefined
        && state.lastCoalesce !== null
        && state.lastCoalesce.key === action.coalesce
        && action.at - state.lastCoalesce.at < 1100
      const project: Project = {
        ...action.project,
        id: state.project.id,
        revision: state.project.revision,
        createdAt: state.project.createdAt,
        updatedAt: state.project.updatedAt,
      }
      return {
        ...state,
        project,
        past: coalesced ? state.past : [...state.past.slice(-(MAX_HISTORY - 1)), state.project],
        future: coalesced ? state.future : [],
        dirty: true,
        changeSeq: state.changeSeq + 1,
        saveState: state.saveState === 'conflict' ? 'conflict' : 'pending',
        saveError: null,
        saveErrorCode: null,
        lastCoalesce: action.coalesce === undefined ? null : { key: action.coalesce, at: action.at },
      }
    }
    case 'undo': {
      if (state.past.length === 0) return state
      const previous = state.past[state.past.length - 1]!
      return {
        ...state,
        project: editableState(state.project, previous),
        past: state.past.slice(0, -1),
        future: [...state.future, state.project].slice(-MAX_HISTORY),
        dirty: true,
        changeSeq: state.changeSeq + 1,
        saveState: state.saveState === 'conflict' ? 'conflict' : 'pending',
        saveError: null,
        saveErrorCode: null,
        lastCoalesce: null,
      }
    }
    case 'redo': {
      if (state.future.length === 0) return state
      const next = state.future[state.future.length - 1]!
      return {
        ...state,
        project: editableState(state.project, next),
        past: [...state.past, state.project].slice(-MAX_HISTORY),
        future: state.future.slice(0, -1),
        dirty: true,
        changeSeq: state.changeSeq + 1,
        saveState: state.saveState === 'conflict' ? 'conflict' : 'pending',
        saveError: null,
        saveErrorCode: null,
        lastCoalesce: null,
      }
    }
    case 'saveStart':
      if (state.saveState === 'conflict' || !state.dirty) return state
      return { ...state, saveState: 'saving', saveError: null, saveErrorCode: null }
    case 'saveAck': {
      const project: Project = {
        ...state.project,
        revision: action.revision,
        updatedAt: action.updatedAt,
      }
      const settled = state.changeSeq === action.seq
      return {
        ...state,
        project,
        dirty: settled ? false : state.dirty,
        ackTick: state.ackTick + 1,
        saveState: settled ? 'saved' : 'pending',
        saveError: null,
        saveErrorCode: null,
      }
    }
    case 'saveError':
      return { ...state, saveState: 'error', saveError: action.message, saveErrorCode: action.code ?? null }
    case 'saveConflict':
      return { ...state, saveState: 'conflict', saveError: null, saveErrorCode: null, dirty: true }
    case 'reload':
      return initialDocState(action.project)
    case 'overwriteSaved': {
      const project: Project = {
        ...state.project,
        revision: action.revision,
        updatedAt: action.updatedAt,
      }
      if (state.changeSeq === action.seq) {
        return { ...state, project, dirty: false, saveState: 'saved', saveError: null, saveErrorCode: null, lastCoalesce: null, ackTick: state.ackTick + 1 }
      }
      return { ...state, project, dirty: true, saveState: 'pending', saveError: null, saveErrorCode: null, ackTick: state.ackTick + 1 }
    }
    default:
      return state
  }
}

function pageSignature(pages: readonly PageInfo[]): string {
  return pages.map(page => `${page.id}:${page.sourceId ?? 'blank'}:${page.sourcePageIndex}:${page.rotation}:${page.width}:${page.height}:${page.cropX ?? 0}:${page.cropY ?? 0}`).join('|')
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise(resolve => { window.setTimeout(resolve, milliseconds) })
}

interface EditorProps {
  projectId: string
  initialProject: Project
  t: PdfStudioTranslate
  onBack: () => void
  onDeleted: () => void
}

interface EditorPageProps {
  projectId: string
  initialProject?: Project
  t: PdfStudioTranslate
  onBack: () => void
  onDeleted: () => void
}

/** Load a project if the caller only has its id, then mount the editing workspace. */
export function PdfEditorPage({ projectId, initialProject, t, onBack, onDeleted }: EditorPageProps) {
  const [state, setState] = useState<
    | { status: 'loading' }
    | { status: 'ready'; project: Project }
    | { status: 'error'; message: string }
  >(initialProject === undefined ? { status: 'loading' } : { status: 'ready', project: initialProject })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (initialProject !== undefined) return
    const controller = new AbortController()
    setState({ status: 'loading' })
    void (async () => {
      try {
        const result = await getProject(projectId, controller.signal)
        if (!controller.signal.aborted) setState({ status: 'ready', project: result.project })
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: 'error', message: localizedError(t, error) })
      }
    })()
    return () => { controller.abort() }
  }, [attempt, initialProject, projectId, t])

  if (state.status === 'ready') {
    return <EditorWorkspace key={projectId} projectId={projectId} initialProject={state.project} t={t} onBack={onBack} onDeleted={onDeleted} />
  }

  return (
    <div className="pdfs-page pdfs-editor-page pdfs-editor-gate">
      <header className="pdfs-editor-head">
        <div className="pdfs-editor-head-start">
          <button type="button" className="pdfs-icon-btn" onClick={onBack} aria-label={t('action.backToLibrary')} title={t('action.backToLibrary')}>
            <IconBack size={18} />
          </button>
          <span className="pdfs-editor-mark"><StudioGlyph size={19} /></span>
          <span className="pdfs-gate-title">{t('panel.title')}</span>
        </div>
      </header>
      <div className="pdfs-gate-body" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' ? (
          <>
            <Spinner size={24} label={t('action.loading')} />
            <p>{t('action.loading')}</p>
          </>
        ) : (
          <>
            <IconAlert size={26} />
            <h2>{t('library.loadError')}</h2>
            <p>{state.message}</p>
            <div className="pdfs-gate-actions">
              <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={() => { setAttempt(value => value + 1) }}>
                {t('action.retry')}
              </button>
              <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={onBack}>{t('action.backToLibrary')}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

/** The editor workspace. Props are fully loaded; the component owns all editing state. */
function EditorWorkspace({ projectId, initialProject, t, onBack, onDeleted }: EditorProps) {
  const [doc, dispatch] = useReducer(docReducer, initialProject, initialEditorState)
  const docRef = useRef(doc)
  docRef.current = doc
  const revisionRef = useRef(doc.project.revision)
  const tRef = useRef(t)
  tRef.current = t
  const activeRef = useRef(true)
  const savePromiseRef = useRef<Promise<void> | null>(null)

  useEffect(() => {
    activeRef.current = true
    return () => { activeRef.current = false }
  }, [])

  const project = doc.project
  const pages = project.pages
  const redactionCount = project.annotations.filter(annotation => annotation.type === 'redact').length
  const searchPageIds = useMemo(() => pages.map(page => page.id), [pages])

  const [tool, setTool] = useState<Tool>('select')
  const [defaults, setDefaults] = useState<ToolDefaults>(DEFAULT_TOOL_DEFAULTS)
  const [selectedPageId, setSelectedPageId] = useState<string | null>(initialProject.pages[0]?.id ?? null)
  const [selectedAnnotationId, setSelectedAnnotationId] = useState<string | null>(null)
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [pagesOpen, setPagesOpen] = useState(true)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [auxPanel, setAuxPanel] = useState<'ocr' | 'form' | 'search' | null>(null)
  const [searchHighlight, setSearchHighlight] = useState<SearchHighlight | null>(null)
  const [applyRedactionsOpen, setApplyRedactionsOpen] = useState(false)
  const [applyingRedactions, setApplyingRedactions] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false)
  const [pageDeleteOpen, setPageDeleteOpen] = useState(false)
  const [resolvingConflict, setResolvingConflict] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importingPdf, setImportingPdf] = useState(false)
  const [importingImage, setImportingImage] = useState(false)
  const [imageTarget, setImageTarget] = useState<{ pageId: string; point: Point } | null>(null)
  const [nameDraft, setNameDraft] = useState(initialProject.name)
  const [previewAttempt, setPreviewAttempt] = useState(0)
  const [pageRenderAttempt, setPageRenderAttempt] = useState(0)
  const [existingTextRuns, setExistingTextRuns] = useState<ExistingTextRun[]>([])
  const [existingTextStatus, setExistingTextStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [preview, setPreview] = useState<{
    status: 'loading' | 'ready' | 'error' | 'blocked'
    doc: PDFDocumentProxy | null
    error: string | null
    signature: string | null
  }>({ status: 'loading', doc: null, error: null, signature: null })
  const loadedSignatureRef = useRef<string | null>(null)
  const mergeInput = useRef<HTMLInputElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const nameFocused = useRef(false)
  const skipNameCommit = useRef(false)
  const newTextAnnotationRef = useRef<string | null>(null)
  const discardOnUnmountRef = useRef(false)
  const layoutInitialized = useRef(false)
  const { toast, showToast, dismissToast } = useToast()
  const [pageRootRef, pageWidth] = useElementWidth<HTMLDivElement>()
  const [setViewerNode, viewerWidth] = useElementWidth<HTMLDivElement>()
  const viewerElementRef = useRef<HTMLDivElement | null>(null)
  const setViewerRef = useCallback((node: HTMLDivElement | null) => {
    viewerElementRef.current = node
    setViewerNode(node)
  }, [setViewerNode])

  const compact = pageWidth > 0 && pageWidth < 960
  const showHeadLabels = pageWidth === 0 || pageWidth >= 860
  const tiny = pageWidth > 0 && pageWidth < 420

  useEffect(() => {
    if (layoutInitialized.current || pageWidth === 0) return
    layoutInitialized.current = true
    setPagesOpen(pageWidth >= 960)
    setInspectorOpen(pageWidth >= 1120)
  }, [pageWidth])

  useEffect(() => {
    if (compact && pagesOpen && inspectorOpen) setInspectorOpen(false)
  }, [compact, inspectorOpen, pagesOpen])

  // Name draft follows undo/redo while the field is not focused.
  useEffect(() => {
    if (!nameFocused.current) setNameDraft(project.name)
  }, [project.name])

  // ---- Save pipeline -------------------------------------------------------
  const beginSave = useCallback((): Promise<void> => {
    if (savePromiseRef.current !== null) return savePromiseRef.current
    const snapshot = docRef.current
    if (!snapshot.dirty) return Promise.resolve()
    if (snapshot.saveState === 'conflict') {
      return Promise.reject(new PdfStudioApiError(tRef.current('error.CONFLICT'), 409, 'CONFLICT'))
    }
    const seq = snapshot.changeSeq
    dispatch({ type: 'saveStart' })
    const operation = (async () => {
      try {
        const response = await saveProjectApi(snapshot.project.id, snapshot.project.revision, draftOf(snapshot.project))
        revisionRef.current = response.project.revision
        cachedDrafts.delete(snapshot.project.id)
        if (!activeRef.current) return
        dispatch({ type: 'saveAck', seq, revision: response.project.revision, updatedAt: response.project.updatedAt })
      } catch (error) {
        if (!activeRef.current) return
        if (error instanceof PdfStudioApiError && error.code === 'CONFLICT') dispatch({ type: 'saveConflict' })
        else dispatch({
          type: 'saveError',
          message: localizedError(tRef.current, error),
          code: error instanceof PdfStudioApiError ? error.code : 'INTERNAL',
        })
        throw error
      } finally {
        savePromiseRef.current = null
      }
    })()
    savePromiseRef.current = operation
    return operation
  }, [])

  useEffect(() => {
    if (!doc.dirty || doc.saveState !== 'pending') return
    const timer = window.setTimeout(() => { void beginSave().catch(() => undefined) }, SAVE_DELAY_MS)
    return () => { window.clearTimeout(timer) }
  }, [beginSave, doc.ackTick, doc.changeSeq, doc.dirty, doc.saveState])

  // Flush the latest draft when the editor unmounts, including an edit made while a save was in flight.
  useEffect(() => () => {
    const snapshot = docRef.current
    if (!snapshot.dirty) return
    if (discardOnUnmountRef.current) return
    const projectId = snapshot.project.id
    if (snapshot.saveState === 'conflict') {
      cachedDrafts.set(projectId, { draft: draftOf(snapshot.project), revision: revisionRef.current })
      return
    }
    const activeSave = savePromiseRef.current
    void (async () => {
      if (activeSave !== null) await activeSave.catch(() => undefined)
      const latest = docRef.current
      if (!latest.dirty || latest.saveState === 'conflict') return
      try {
        await saveProjectApi(projectId, revisionRef.current, draftOf(latest.project))
        cachedDrafts.delete(projectId)
      } catch (error) {
        cachedDrafts.set(projectId, { draft: draftOf(latest.project), revision: revisionRef.current })
        // Never overwrite another writer's work from an unmount flush. Network failures are
        // best-effort here; the next open retries from the last durable save.
        if (error instanceof PdfStudioApiError && error.code === 'CONFLICT') return
      }
    })()
  }, [])

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent): void => {
      const current = docRef.current
      if (current.dirty || current.saveState === 'conflict' || current.saveState === 'error') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', guard)
    return () => { window.removeEventListener('beforeunload', guard) }
  }, [])

  const ensureSaved = useCallback(async (): Promise<void> => {
    for (let attempt = 0; attempt < 80; attempt += 1) {
      await sleep(0)
      const current = docRef.current
      if (current.saveState === 'conflict') throw new PdfStudioApiError(tRef.current('error.CONFLICT'), 409, 'CONFLICT')
      if (!current.dirty) return
      if (savePromiseRef.current !== null) {
        await savePromiseRef.current
        continue
      }
      await beginSave()
    }
    throw new PdfStudioApiError(tRef.current('editor.saveFailed'), 500, 'INTERNAL')
  }, [beginSave])

  /** Leave only after the latest draft is durable, or after an explicit discard confirmation. */
  const requestBack = useCallback(async (): Promise<void> => {
    if (leaving) return
    const current = docRef.current
    if (current.saveState === 'conflict' || (current.dirty && current.saveState === 'error')) {
      setLeaveConfirmOpen(true)
      return
    }
    if (!current.dirty) {
      onBack()
      return
    }
    setLeaving(true)
    try {
      await ensureSaved()
      if (activeRef.current) onBack()
    } catch {
      if (activeRef.current) {
        setLeaving(false)
        setLeaveConfirmOpen(true)
      }
    }
  }, [ensureSaved, leaving, onBack])

  // ---- Pages and selection -------------------------------------------------
  const selectedPage = pages.find(page => page.id === selectedPageId) ?? pages[0] ?? null
  const selectedPageIndex = selectedPage === null ? -1 : pages.findIndex(page => page.id === selectedPage.id)
  const pageAnnotations = useMemo(
    () => selectedPage === null ? [] : project.annotations.filter(annotation => annotation.pageId === selectedPage.id),
    [project.annotations, selectedPage],
  )
  const selectedAnnotation = selectedAnnotationId === null
    ? null
    : pageAnnotations.find(annotation => annotation.id === selectedAnnotationId) ?? null
  const display = selectedPage === null ? null : pageDisplaySize(selectedPage)

  useEffect(() => {
    if (pages.length === 0) {
      if (selectedPageId !== null) {
        setSelectedPageId(null)
        setSelectedAnnotationId(null)
        setEditingAnnotationId(null)
      }
      return
    }
    if (selectedPageId === null || !pages.some(page => page.id === selectedPageId)) {
      setSelectedPageId(pages[0]!.id)
    }
  }, [pages, selectedPageId])

  useEffect(() => {
    if (selectedAnnotationId !== null && !pageAnnotations.some(annotation => annotation.id === selectedAnnotationId)) {
      setSelectedAnnotationId(null)
    }
    if (editingAnnotationId !== null && !pageAnnotations.some(annotation => annotation.id === editingAnnotationId)) {
      setEditingAnnotationId(null)
    }
  }, [editingAnnotationId, pageAnnotations, selectedAnnotationId])

  // ---- Base preview --------------------------------------------------------
  const signature = useMemo(() => {
    const ocr = (project.ocr ?? []).map(entry => `${entry.pageId}:${entry.language}:${entry.words.length}:${entry.createdAt}`).join(',')
    const form = (project.form ?? []).map(field => `${field.name}=${field.value ?? ''}`).join('|')
    return `${pageSignature(pages)}|ocr:${ocr}|form:${form}`
  }, [pages, project.ocr, project.form])

  useEffect(() => {
    if (loadedSignatureRef.current === signature) return
    if (signature === '') return
    let disposed = false
    let controller: AbortController | undefined
    let loadingTask: PDFDocumentLoadingTask | undefined
    const run = async (): Promise<void> => {
      setPreview({ status: 'loading', doc: null, error: null, signature: null })
      while (!disposed) {
        const current = docRef.current
        if (current.saveState === 'conflict' || current.saveState === 'error') {
          setPreview({ status: 'blocked', doc: null, error: current.saveError, signature: null })
          return
        }
        if (!current.dirty && current.saveState !== 'saving') break
        await sleep(100)
      }
      if (disposed) return
      const current = docRef.current
      controller = new AbortController()
      try {
        const bytes = await fetchBasePreview(projectId, current.project.revision, controller.signal)
        if (disposed) return
        loadingTask = createLoadingTask(bytes)
        const loaded = await loadingTask.promise
        if (disposed) {
          void loadingTask.destroy().catch(() => undefined)
          return
        }
        loadedSignatureRef.current = signature
        setPreview({ status: 'ready', doc: loaded, error: null, signature })
      } catch (error) {
        if (disposed) return
        const name = (error as { name?: string }).name
        if (name === 'AbortError' || name === 'RenderingCancelledException') return
        loadedSignatureRef.current = null
        setPreview({ status: 'error', doc: null, error: localizedError(tRef.current, error), signature: null })
      }
    }
    void run()
    return () => {
      disposed = true
      controller?.abort()
      if (loadingTask !== undefined) void loadingTask.destroy().catch(() => undefined)
      loadedSignatureRef.current = null
    }
  }, [projectId, previewAttempt, signature])

  useEffect(() => {
    if (preview.status === 'blocked' && !doc.dirty && doc.saveState === 'saved') {
      setPreviewAttempt(value => value + 1)
    }
  }, [doc.dirty, doc.saveState, preview.status])

  const previewReady = preview.status === 'ready' && preview.doc !== null && preview.signature === signature

  // ---- Existing page text --------------------------------------------------
  useEffect(() => {
    if (tool !== 'edit-text' || !previewReady || preview.doc === null || selectedPageIndex < 0 || display === null) {
      setExistingTextRuns([])
      setExistingTextStatus('idle')
      return
    }
    const doc = preview.doc
    const pageIndex = selectedPageIndex
    const pageWidth = display.width
    const pageHeight = display.height
    let cancelled = false
    setExistingTextRuns([])
    setExistingTextStatus('loading')
    void (async () => {
      try {
        if (typeof document !== 'undefined' && document.fonts !== undefined) {
          await Promise.allSettled([
            document.fonts.load('400 16px "PDF Studio Sans"'),
            document.fonts.load('700 16px "PDF Studio Sans"'),
            document.fonts.load('italic 400 16px "PDF Studio Sans"'),
            document.fonts.load('italic 700 16px "PDF Studio Sans"'),
          ])
        }
        const page = await doc.getPage(pageIndex + 1)
        const viewport = page.getViewport({ scale: 1 })
        if (Math.abs(viewport.width - pageWidth) > 1.5 || Math.abs(viewport.height - pageHeight) > 1.5) {
          throw new Error('The text layer geometry does not match the displayed page.')
        }
        const content = await page.getTextContent()
        await page.getOperatorList().catch(() => undefined)
        const fontStyles = new Map<string, { bold?: boolean; italic?: boolean; fontFamily?: FontFamily } | undefined>()
        const fontStyleFor = (fontName: string): { bold?: boolean; italic?: boolean; fontFamily?: FontFamily } | undefined => {
          if (fontStyles.has(fontName)) return fontStyles.get(fontName)
          let style: { bold?: boolean; italic?: boolean; fontFamily?: FontFamily } | undefined
          try {
            const font = page.commonObjs.get(fontName) as { bold?: boolean; italic?: boolean; name?: string; fallbackName?: string } | undefined
            if (font === undefined) {
              style = undefined
            } else {
              const descriptor = `${font.name ?? ''} ${font.fallbackName ?? ''}`.toLowerCase()
              const fontFamily: FontFamily = /mono|courier|consolas|menlo/.test(descriptor)
                ? 'mono'
                : /narrow|condensed/.test(descriptor)
                  ? 'condensed'
                  : /serif|times|georgia|roman/.test(descriptor)
                    ? /times|georgia|roman/.test(descriptor) ? 'classic' : 'serif'
                    : 'sans'
              style = { bold: font.bold === true, italic: font.italic === true, fontFamily }
            }
          } catch {
            style = undefined
          }
          fontStyles.set(fontName, style)
          return style
        }
        if (cancelled) return
        setExistingTextRuns(collectExistingTextRuns(content, viewport, fontStyleFor))
        setExistingTextStatus('ready')
      } catch {
        if (!cancelled) {
          setExistingTextRuns([])
          setExistingTextStatus('error')
        }
      }
    })()
    return () => { cancelled = true }
  }, [display?.height, display?.width, preview.doc, previewReady, selectedPageIndex, tool])

  // ---- Main page rendering -------------------------------------------------
  const targetWidth = viewerWidth > 0 ? Math.max(160, Math.floor((viewerWidth - 48) * zoom)) : 0
  const mainRender = usePdfPageRender(
    previewReady ? preview.doc : null,
    selectedPageIndex >= 0 ? selectedPageIndex + 1 : 1,
    targetWidth,
    pageRenderAttempt,
  )

  useEffect(() => {
    if (selectedPage === null) return
    viewerElementRef.current?.scrollTo({ top: 0, left: 0 })
    setEditingAnnotationId(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset scroll on page change
  }, [selectedPage?.id])

  // ---- Local change helpers ------------------------------------------------
  const commitProject = useCallback((next: Project | ProjectDraft, coalesce?: string): void => {
    dispatch({ type: 'commit', project: next, at: Date.now(), ...coalesce === undefined ? {} : { coalesce } })
  }, [])

  const adoptServerProject = useCallback((next: Project, options: { keepTool?: boolean } = {}): void => {
    revisionRef.current = next.revision
    cachedDrafts.delete(projectId)
    dispatch({ type: 'reload', project: next })
    setSelectedPageId(previous => next.pages.some(page => page.id === previous) ? previous : next.pages[0]?.id ?? null)
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
    setSearchHighlight(previous => previous !== null && next.pages.some(page => page.id === previous.pageId) ? previous : null)
    if (options.keepTool !== true) setTool('select')
  }, [projectId])

  const runOcrFromPanel = useCallback(async (
    options: { pageIds: string[]; language: string },
    onProgress: (current: number, total: number) => void,
  ): Promise<void> => {
    await ensureSaved()
    let words = 0
    for (let index = 0; index < options.pageIds.length; index += 1) {
      onProgress(index + 1, options.pageIds.length)
      const result = await runOcrApi(projectId, { language: options.language, pageIds: [options.pageIds[index]!] })
      words += result.pages.reduce((sum, page) => sum + page.words, 0)
      if (!activeRef.current) return
      adoptServerProject(result.project, { keepTool: true })
    }
    if (!activeRef.current) return
    setTool('edit-text')
    if (compact) setAuxPanel(null)
    showToast(tRef.current('ocr.done', { words, pages: options.pageIds.length }), 'info')
  }, [adoptServerProject, compact, ensureSaved, projectId, showToast])

  const clearOcrFromPanel = useCallback(async (pageIds?: string[]): Promise<void> => {
    await ensureSaved()
    const result = await clearOcrApi(projectId, pageIds)
    if (activeRef.current) adoptServerProject(result.project, { keepTool: true })
  }, [adoptServerProject, ensureSaved, projectId])

  const refreshFormFromPanel = useCallback(async (): Promise<void> => {
    await ensureSaved()
    const result = await refreshFormFieldsApi(projectId)
    if (activeRef.current) adoptServerProject(result.project, { keepTool: true })
  }, [adoptServerProject, ensureSaved, projectId])

  const changeFormField = useCallback((name: string, value: string | null): void => {
    const current = docRef.current.project
    try {
      commitProject(setFormFieldValue(current, name, value), `form:${name}`)
    } catch (error) {
      showToast(localizedError(tRef.current, error), 'error')
    }
  }, [commitProject, showToast])

  const applyRedactionsNow = useCallback(async (): Promise<void> => {
    if (applyingRedactions) return
    setApplyingRedactions(true)
    try {
      await ensureSaved()
      const result = await applyRedactionsApi(projectId)
      if (!activeRef.current) return
      adoptServerProject(result.project)
      setApplyRedactionsOpen(false)
      showToast(tRef.current('redact.applied', { pages: result.pages.length }), 'info')
    } catch (error) {
      if (activeRef.current) showToast(localizedError(tRef.current, error), 'error')
    } finally {
      if (activeRef.current) setApplyingRedactions(false)
    }
  }, [adoptServerProject, applyingRedactions, ensureSaved, projectId, showToast])

  const annotationLimitReached = useCallback((): boolean => {
    if (docRef.current.project.annotations.length < MAX_ANNOTATIONS) return false
    showToast(tRef.current('editor.annotationsLimit', { limit: MAX_ANNOTATIONS }), 'error')
    return true
  }, [showToast])

  const changeSelectedAnnotation = useCallback((annotation: Annotation, coalesceKey?: string): void => {
    const current = docRef.current.project
    const previous = current.annotations.find(candidate => candidate.id === annotation.id)
    let next = annotation
    if (annotation.type === 'text' && annotation.background !== undefined && previous?.type === 'text') {
      const changed = annotation.width !== previous.width
        || annotation.text !== previous.text
        || annotation.fontSize !== previous.fontSize
        || annotation.bold !== previous.bold
        || annotation.italic !== previous.italic
        || annotation.fontFamily !== previous.fontFamily
      if (changed) {
        const measured = measureWrappedTextHeight(
          annotation.text,
          annotation.width,
          annotation.fontSize,
          annotation.bold === true,
          annotation.italic === true,
          annotation.fontFamily ?? 'sans',
        )
        if (measured !== null) next = { ...annotation, height: measured }
      }
    }
    commitProject(replaceAnnotation(current, next), coalesceKey)
  }, [commitProject])

  const setDefaultsSafe = useCallback((next: ToolDefaults): void => {
    setDefaults(next)
  }, [])

  const chooseTool = useCallback((next: Tool): void => {
    setTool(next)
    setSelectedAnnotationId(null)
  }, [])

  const selectPage = useCallback((pageId: string): void => {
    setSelectedPageId(pageId)
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
    setPageRenderAttempt(0)
    if (compact) setPagesOpen(false)
  }, [compact])

  const movePage = useCallback((pageId: string, toIndex: number): void => {
    const current = docRef.current.project
    const from = current.pages.findIndex(page => page.id === pageId)
    if (from < 0) return
    const target = Math.max(0, Math.min(current.pages.length - 1, toIndex))
    if (from === target) return
    commitProject(movePageInProject(current, pageId, target))
  }, [commitProject])

  const addBlankPage = useCallback((): void => {
    const current = docRef.current.project
    if (current.pages.length >= MAX_PAGES) {
      showToast(tRef.current('editor.pagesLimit', { limit: MAX_PAGES }), 'error')
      return
    }
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0] ?? null
    const index = active === null ? 0 : current.pages.findIndex(page => page.id === active.id) + 1
    const next = insertBlankPage(current, {
      index,
      ...active === null ? {} : { width: active.width, height: active.height },
    })
    const inserted = next.pages[index]
    commitProject(next)
    setTool('select')
    setSelectedPageId(inserted?.id ?? null)
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
    setPageRenderAttempt(0)
    if (compact) setPagesOpen(false)
  }, [commitProject, compact, selectedPageId, showToast])

  const rotatePage = useCallback((delta: number): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    commitProject(rotatePageInProject(current, active.id, delta))
  }, [commitProject, selectedPageId])

  const duplicateSelectedPage = useCallback((): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    if (current.pages.length >= MAX_PAGES) {
      showToast(tRef.current('editor.pagesLimit', { limit: MAX_PAGES }), 'error')
      return
    }
    if (current.annotations.length + current.annotations.filter(annotation => annotation.pageId === active.id).length > MAX_ANNOTATIONS) {
      showToast(tRef.current('editor.annotationsLimit', { limit: MAX_ANNOTATIONS }), 'error')
      return
    }
    const fromIndex = current.pages.findIndex(page => page.id === active.id)
    const next = duplicatePageInProject(current, active.id)
    const copy = next.pages[fromIndex + 1]
    commitProject(next)
    setSelectedPageId(copy?.id ?? active.id)
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
    setPageRenderAttempt(0)
  }, [commitProject, selectedPageId, showToast])

  const deleteSelectedPage = useCallback((): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    if (current.pages.length <= 1) {
      showToast(tRef.current('editor.onlyPage'), 'error')
      return
    }
    const activeIndex = current.pages.findIndex(page => page.id === active.id)
    const next = deletePagesFromProject(current, [active.id])
    const fallback = next.pages[Math.min(activeIndex, next.pages.length - 1)]
    commitProject(next)
    setSelectedPageId(fallback?.id ?? null)
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
    setPageRenderAttempt(0)
  }, [commitProject, selectedPageId, showToast])

  const moveSelectedPage = useCallback((delta: -1 | 1): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const index = current.pages.findIndex(page => page.id === active.id)
    const target = index + delta
    if (target < 0 || target >= current.pages.length) return
    commitProject(movePageInProject(current, active.id, target))
  }, [commitProject, selectedPageId])

  const deleteSelectedAnnotation = useCallback((): void => {
    const current = docRef.current
    const id = selectedAnnotationId
    if (id === null || !current.project.annotations.some(annotation => annotation.id === id)) return
    commitProject(removeAnnotationsFromProject(current.project, [id]))
    setSelectedAnnotationId(null)
    setEditingAnnotationId(null)
  }, [commitProject, selectedAnnotationId])

  const nudgeSelected = useCallback((deltaX: number, deltaY: number): void => {
    const current = docRef.current.project
    const annotation = current.annotations.find(candidate => candidate.id === selectedAnnotationId)
    if (annotation === undefined) return
    const page = current.pages.find(candidate => candidate.id === annotation.pageId)
    if (page === undefined) return
    const size = pageDisplaySize(page)
    const x = Math.max(Math.min(annotation.x + deltaX, Math.max(0, size.width - annotation.width)), Math.min(0, annotation.x))
    const y = Math.max(Math.min(annotation.y + deltaY, Math.max(0, size.height - annotation.height)), Math.min(0, annotation.y))
    const moved = translateAnnotation(annotation, x - annotation.x, y - annotation.y)
    changeSelectedAnnotation(moved, `nudge:${annotation.id}`)
  }, [changeSelectedAnnotation, selectedAnnotationId])

  const startTextEdit = useCallback((id: string): void => {
    newTextAnnotationRef.current = null
    setTool('select')
    setSelectedAnnotationId(id)
    setEditingAnnotationId(id)
  }, [])

  // ---- Annotation creation -------------------------------------------------
  const createText = useCallback((point: Point): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const size = pageDisplaySize(active)
    const x = Math.max(0, Math.min(point.x, Math.max(0, size.width - 40)))
    const width = Math.max(40, Math.min(260, size.width - x))
    const initialText = tRef.current('textEdit.newText')
    const annotation: TextAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'text',
      x,
      y: Math.max(0, Math.min(point.y, size.height - 8)),
      width,
      height: 0,
      text: initialText,
      fontSize: defaults.text.fontSize,
      color: defaults.text.color,
      ...defaults.text.bold ? { bold: true } : {},
      ...defaults.text.italic ? { italic: true } : {},
      ...defaults.text.fontFamily !== 'sans' ? { fontFamily: defaults.text.fontFamily } : {},
      ...defaults.text.underline ? { underline: true } : {},
      ...defaults.text.strikethrough ? { strikethrough: true } : {},
      ...defaults.text.align !== 'left' ? { align: defaults.text.align } : {},
    }
    annotation.height = estimateTextBoxHeight(annotation)
    commitProject(addAnnotationToProject(current, annotation))
    newTextAnnotationRef.current = annotation.id
    setTool('select')
    setSelectedAnnotationId(annotation.id)
    setEditingAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.text, selectedPageId])

  const createHighlight = useCallback((rect: Rect): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const annotation: HighlightAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'highlight',
      ...rect,
      color: defaults.highlight.color,
      opacity: defaults.highlight.opacity,
    }
    commitProject(addAnnotationToProject(current, annotation))
    setTool('select')
    setSelectedAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.highlight, selectedPageId])

  const createRect = useCallback((rect: Rect): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const annotation: RectAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'rect',
      ...rect,
      strokeColor: defaults.rect.strokeColor,
      strokeWidth: defaults.rect.strokeWidth,
      opacity: defaults.rect.opacity,
      ...defaults.rect.fillColor === null ? {} : { fillColor: defaults.rect.fillColor },
    }
    commitProject(addAnnotationToProject(current, annotation))
    setTool('select')
    setSelectedAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.rect, selectedPageId])

  const createRule = useCallback((kind: 'strike' | 'underline', rect: Rect): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const style = kind === 'strike' ? defaults.strike : defaults.underline
    const annotation: StrikeAnnotation | UnderlineAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: kind,
      ...rect,
      color: style.color,
      strokeWidth: style.strokeWidth,
      opacity: style.opacity,
    }
    commitProject(addAnnotationToProject(current, annotation))
    setTool('select')
    setSelectedAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.strike, defaults.underline, selectedPageId])

  const createStrike = useCallback((rect: Rect): void => { createRule('strike', rect) }, [createRule])
  const createUnderline = useCallback((rect: Rect): void => { createRule('underline', rect) }, [createRule])

  const createRedact = useCallback((rect: Rect): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const annotation: RedactAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'redact',
      ...rect,
      fillColor: defaults.redact.fillColor,
      opacity: defaults.redact.opacity,
    }
    commitProject(addAnnotationToProject(current, annotation))
    setSelectedAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.redact, selectedPageId])

  const createNote = useCallback((point: Point): void => {
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const display = pageDisplaySize(active)
    const size = 26
    const annotation: NoteAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'note',
      x: Math.max(0, Math.min(point.x - size / 2, Math.max(0, display.width - size))),
      y: Math.max(0, Math.min(point.y - size / 2, Math.max(0, display.height - size))),
      width: size,
      height: size,
      text: '',
      color: defaults.note.color,
      opacity: defaults.note.opacity,
    }
    commitProject(addAnnotationToProject(current, annotation))
    setTool('select')
    setSelectedAnnotationId(annotation.id)
    setAuxPanel(null)
    setInspectorOpen(true)
  }, [annotationLimitReached, commitProject, defaults.note, selectedPageId])

  const createInk = useCallback((points: Point[]): void => {
    if (points.length < 2) return
    if (annotationLimitReached()) return
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const xs = points.map(point => point.x)
    const ys = points.map(point => point.y)
    const minX = Math.min(...xs)
    const minY = Math.min(...ys)
    const maxX = Math.max(...xs)
    const maxY = Math.max(...ys)
    const annotation: InkAnnotation = {
      id: newId('an'),
      pageId: active.id,
      type: 'ink',
      x: minX,
      y: minY,
      width: Math.max(0.5, maxX - minX),
      height: Math.max(0.5, maxY - minY),
      points: points.map(point => [point.x, point.y] as [number, number]),
      color: defaults.ink.color,
      strokeWidth: defaults.ink.strokeWidth,
      opacity: defaults.ink.opacity,
    }
    commitProject(addAnnotationToProject(current, annotation))
    setTool('select')
    setSelectedAnnotationId(annotation.id)
  }, [annotationLimitReached, commitProject, defaults.ink, selectedPageId])

  const requestImage = useCallback((point: Point): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    setImageTarget({ pageId: active.id, point })
    imageInput.current?.click()
  }, [selectedPageId])

  const pickImageFromInspector = useCallback((): void => {
    const current = docRef.current.project
    const active = current.pages.find(page => page.id === selectedPageId) ?? current.pages[0]
    if (active === undefined) return
    const size = pageDisplaySize(active)
    setImageTarget({
      pageId: active.id,
      point: { x: Math.round(size.width * 0.1), y: Math.round(size.height * 0.1) },
    })
    imageInput.current?.click()
  }, [selectedPageId])

  const finishTextEdit = useCallback((id: string, rawText: string): void => {
    if (newTextAnnotationRef.current === id) newTextAnnotationRef.current = null
    const current = docRef.current.project
    const annotation = current.annotations.find(candidate => candidate.id === id)
    setEditingAnnotationId(null)
    if (annotation === undefined || annotation.type !== 'text') return
    const text = rawText
    if (text.trim() === '') {
      commitProject(removeAnnotationsFromProject(current, [id]))
      setSelectedAnnotationId(null)
      return
    }
    if (text === annotation.text) return
    const estimated = estimateTextBoxHeight({ text, width: annotation.width, fontSize: annotation.fontSize })
    const height = annotation.background === undefined
      ? estimated
      : measureWrappedTextHeight(text, annotation.width, annotation.fontSize, annotation.bold === true, annotation.italic === true, annotation.fontFamily ?? 'sans') ?? estimated
    const next: TextAnnotation = { ...annotation, text, height }
    commitProject(replaceAnnotation(current, next))
  }, [commitProject])

  const cancelTextEdit = useCallback((): void => {
    const createdId = newTextAnnotationRef.current
    newTextAnnotationRef.current = null
    setEditingAnnotationId(null)
    if (createdId === null) return
    const current = docRef.current
    if (!current.project.annotations.some(annotation => annotation.id === createdId)) return
    commitProject(removeAnnotationsFromProject(current.project, [createdId]))
    setSelectedAnnotationId(null)
  }, [commitProject])

  // ---- Uploads -------------------------------------------------------------
  const mergePdf = useCallback(async (file: File): Promise<void> => {
    if (importingPdf) return
    if (!(file.type === 'application/pdf' || /\.pdf$/i.test(file.name))) {
      showToast(tRef.current('library.fileRejected'), 'error')
      return
    }
    setImportingPdf(true)
    try {
      const uploaded = await uploadSource(projectId, file, false)
      if (uploaded.source.kind !== 'pdf') throw new PdfStudioApiError(tRef.current('error.UNSUPPORTED_MEDIA'), 415, 'UNSUPPORTED_MEDIA')
      const current = docRef.current.project
      if (current.pages.length + uploaded.pages.length > MAX_PAGES) {
        showToast(tRef.current('editor.pagesLimit', { limit: MAX_PAGES }), 'error')
        return
      }
      let next = appendSourcePages(current, uploaded.source, uploaded.pages)
      if (uploaded.form !== undefined) next = appendFormFields(next, uploaded.form)
      const firstNew = next.pages[current.pages.length]
      commitProject(next)
      setTool('select')
      setSelectedPageId(firstNew?.id ?? current.pages[0]?.id ?? null)
      setSelectedAnnotationId(null)
      setEditingAnnotationId(null)
      setPageRenderAttempt(0)
    } catch (error) {
      if (activeRef.current) showToast(localizedError(tRef.current, error), 'error')
    } finally {
      if (activeRef.current) setImportingPdf(false)
    }
  }, [commitProject, importingPdf, projectId, showToast])

  const insertImage = useCallback(async (file: File): Promise<void> => {
    if (importingImage || imageTarget === null) return
    if (!(file.type === 'image/png' || file.type === 'image/jpeg' || /\.(png|jpe?g)$/i.test(file.name))) {
      showToast(tRef.current('error.UNSUPPORTED_MEDIA'), 'error')
      return
    }
    if (annotationLimitReached()) return
    setImportingImage(true)
    try {
      const uploaded = await uploadSource(projectId, file, false)
      if (uploaded.source.kind !== 'image') throw new PdfStudioApiError(tRef.current('error.UNSUPPORTED_MEDIA'), 415, 'UNSUPPORTED_MEDIA')
      if (annotationLimitReached()) return
      const current = docRef.current.project
      const page = current.pages.find(candidate => candidate.id === imageTarget.pageId)
      if (page === undefined) throw new PdfStudioApiError(tRef.current('error.BAD_REQUEST'), 400, 'BAD_REQUEST')
      const size = pageDisplaySize(page)
      const aspect = (uploaded.source.width ?? 1) / Math.max(1, uploaded.source.height ?? 1)
      let width = Math.min(220, Math.max(72, size.width * 0.4))
      let height = width / aspect
      const maxHeight = size.height * 0.8
      if (height > maxHeight) {
        height = maxHeight
        width = height * aspect
      }
      width = Math.min(width, size.width)
      height = Math.min(height, size.height)
      const x = Math.max(0, Math.min(imageTarget.point.x, size.width - width))
      const y = Math.max(0, Math.min(imageTarget.point.y, size.height - height))
      const annotation: ImageAnnotation = {
        id: newId('an'),
        pageId: page.id,
        type: 'image',
        sourceId: uploaded.source.id,
        x,
        y,
        width,
        height,
        ...defaults.image.opacity === 1 ? {} : { opacity: defaults.image.opacity },
      }
      const withSource = { ...current, sources: [...current.sources, uploaded.source] }
      const next = addAnnotationToProject(withSource, annotation)
      commitProject(next)
      setTool('select')
      setSelectedAnnotationId(annotation.id)
      setEditingAnnotationId(null)
    } catch (error) {
      if (activeRef.current) showToast(localizedError(tRef.current, error), 'error')
    } finally {
      if (activeRef.current) {
        setImportingImage(false)
        setImageTarget(null)
      }
    }
  }, [annotationLimitReached, commitProject, defaults.image.opacity, imageTarget, importingImage, projectId, showToast])

  // ---- Project-level actions ----------------------------------------------
  const commitName = useCallback((): void => {
    nameFocused.current = false
    if (skipNameCommit.current) {
      skipNameCommit.current = false
      setNameDraft(docRef.current.project.name)
      return
    }
    const current = docRef.current.project
    const next = nameDraft.trim()
    if (next === '') {
      setNameDraft(current.name)
      return
    }
    if (next === current.name) {
      setNameDraft(current.name)
      return
    }
    commitProject({ ...current, name: next })
  }, [commitProject, nameDraft])

  const saveDetails = useCallback((name: string, meta: ProjectMeta): void => {
    const current = docRef.current.project
    const sameMeta = JSON.stringify(current.meta) === JSON.stringify(meta)
    if (name !== current.name || !sameMeta) {
      commitProject(setMetadataInProject({ ...current, name }, meta))
    }
    setDetailsOpen(false)
  }, [commitProject])

  const confirmDeleteProject = useCallback(async (): Promise<void> => {
    if (deleting) return
    setDeleting(true)
    try {
      await deleteProject(projectId)
      cachedDrafts.delete(projectId)
      discardOnUnmountRef.current = true
      if (activeRef.current) onDeleted()
    } catch (error) {
      if (activeRef.current) {
        showToast(localizedError(tRef.current, error), 'error')
        setDeleteOpen(false)
      }
    } finally {
      if (activeRef.current) setDeleting(false)
    }
  }, [deleting, onDeleted, projectId, showToast])

  const reloadLatest = useCallback(async (message?: string, guardSeq?: number): Promise<void> => {
    if (resolvingConflict) return
    setResolvingConflict(true)
    try {
      const latest = await getProject(projectId)
      if (!activeRef.current) return
      if (guardSeq !== undefined && docRef.current.changeSeq !== guardSeq) return
      revisionRef.current = latest.project.revision
      cachedDrafts.delete(projectId)
      dispatch({ type: 'reload', project: latest.project })
      setSelectedPageId(latest.project.pages[0]?.id ?? null)
      setSelectedAnnotationId(null)
      setEditingAnnotationId(null)
      setTool('select')
      setPageRenderAttempt(0)
      showToast(message ?? tRef.current('editor.reloaded'), 'info')
    } catch (error) {
      if (activeRef.current) showToast(localizedError(tRef.current, error), 'error')
    } finally {
      if (activeRef.current) setResolvingConflict(false)
    }
  }, [projectId, resolvingConflict, showToast])

  const keepMine = useCallback(async (): Promise<void> => {
    if (resolvingConflict) return
    setResolvingConflict(true)
    try {
      const latest = await getProject(projectId)
      const current = docRef.current
      const seq = current.changeSeq
      const response = await saveProjectApi(projectId, latest.project.revision, draftOf(current.project))
      if (!activeRef.current) return
      revisionRef.current = response.project.revision
      cachedDrafts.delete(projectId)
      dispatch({ type: 'overwriteSaved', seq, revision: response.project.revision, updatedAt: response.project.updatedAt })
      showToast(tRef.current('editor.overwrote'), 'info')
    } catch (error) {
      if (!activeRef.current) return
      if (error instanceof PdfStudioApiError && error.code === 'CONFLICT') dispatch({ type: 'saveConflict' })
      else dispatch({
        type: 'saveError',
        message: localizedError(tRef.current, error),
        code: error instanceof PdfStudioApiError ? error.code : 'INTERNAL',
      })
      showToast(localizedError(tRef.current, error), 'error')
    } finally {
      if (activeRef.current) setResolvingConflict(false)
    }
  }, [projectId, resolvingConflict, showToast])

  const exportPdf = useCallback(async (): Promise<void> => {
    if (exporting) return
    if (docRef.current.project.pages.length === 0) {
      showToast(tRef.current('error.NO_PAGES'), 'error')
      return
    }
    setExporting(true)
    let saved = false
    let seqAtRequest = -1
    try {
      await ensureSaved()
      saved = true
      seqAtRequest = docRef.current.changeSeq
      const result = await fetchExport(projectId, revisionRef.current)
      downloadBlob(result.blob, result.filename)
      showToast(tRef.current('editor.exported'), 'info')
    } catch (error) {
      if (!activeRef.current) return
      if (saved && error instanceof PdfStudioApiError && error.code === 'CONFLICT' && docRef.current.changeSeq === seqAtRequest) {
        showToast(tRef.current('error.CONFLICT'), 'error')
        await reloadLatest(tRef.current('editor.exportConflictReloaded'), seqAtRequest)
      } else {
        showToast(localizedError(tRef.current, error), 'error')
      }
    } finally {
      if (activeRef.current) setExporting(false)
    }
  }, [ensureSaved, exporting, projectId, reloadLatest, showToast])

  const retrySave = useCallback((): void => {
    void beginSave().catch(() => undefined)
  }, [beginSave])

  // ---- Keyboard shortcuts --------------------------------------------------
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target !== null) {
        const tag = target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return
      }
      if (detailsOpen || deleteOpen || leaveConfirmOpen || pageDeleteOpen || applyRedactionsOpen) return
      const mod = event.metaKey || event.ctrlKey
      const key = event.key.toLowerCase()
      const current = docRef.current.project
      const interactive = target !== null
        && typeof target.closest === 'function'
        && target.closest('button, a, [role="button"], [role="menuitem"], [role="tab"], summary, label') !== null
      if (mod) {
        if (key === 'z') {
          event.preventDefault()
          if (event.shiftKey) dispatch({ type: 'redo' })
          else dispatch({ type: 'undo' })
          return
        }
        if (key === 'y') {
          event.preventDefault()
          dispatch({ type: 'redo' })
          return
        }
        if (key === 's') {
          event.preventDefault()
          void beginSave().catch(() => undefined)
          return
        }
        return
      }
      if (event.altKey) return
      if (interactive && (key === 'delete' || key === 'backspace' || key === 'enter' || key.startsWith('arrow'))) return
      if (key === 'v' || key === 't' || key === 'e' || key === 'h' || key === 'r' || key === 's' || key === 'u' || key === 'p' || key === 'i' || key === 'n' || key === 'x') {
        event.preventDefault()
        const map: Record<string, Tool> = {
          v: 'select', t: 'text', e: 'edit-text', h: 'highlight', r: 'rect', s: 'strike', u: 'underline',
          p: 'ink', i: 'image', n: 'note', x: 'redact',
        }
        chooseTool(map[key]!)
        return
      }
      if (key === 'delete' || key === 'backspace') {
        if (selectedAnnotationId !== null) {
          event.preventDefault()
          deleteSelectedAnnotation()
        }
        return
      }
      if (key === 'escape') {
        if (auxPanel !== null) {
          event.preventDefault()
          setAuxPanel(null)
          setSearchHighlight(null)
          return
        }
        if (compact && (pagesOpen || inspectorOpen || auxPanel !== null)) {
          event.preventDefault()
          setPagesOpen(false)
          setInspectorOpen(false)
          setAuxPanel(null)
          setSearchHighlight(null)
          return
        }
        if (tool !== 'select') {
          event.preventDefault()
          setTool('select')
          setSelectedAnnotationId(null)
        } else if (selectedAnnotationId !== null) {
          event.preventDefault()
          setSelectedAnnotationId(null)
        }
        return
      }
      if (key === 'enter') {
        const selected = current.annotations.find(annotation => annotation.id === selectedAnnotationId)
        if (selected?.type === 'text') {
          event.preventDefault()
          startTextEdit(selected.id)
        }
        return
      }
      if (key.startsWith('arrow') && selectedAnnotationId !== null) {
        event.preventDefault()
        const amount = event.shiftKey ? 10 : 1
        const dx = key === 'arrowleft' ? -amount : key === 'arrowright' ? amount : 0
        const dy = key === 'arrowup' ? -amount : key === 'arrowdown' ? amount : 0
        nudgeSelected(dx, dy)
      }
    }
    window.addEventListener('keydown', handler)
    return () => { window.removeEventListener('keydown', handler) }
  }, [applyRedactionsOpen, auxPanel, beginSave, chooseTool, compact, deleteOpen, deleteSelectedAnnotation, detailsOpen, inspectorOpen, leaveConfirmOpen, nudgeSelected, pageDeleteOpen, pagesOpen, selectedAnnotationId, startTextEdit, tool])

  // ---- Render helpers ------------------------------------------------------
  const togglePages = useCallback((): void => {
    if (compact) {
      setPagesOpen(current => !current)
      setInspectorOpen(false)
      setAuxPanel(null)
    } else {
      setPagesOpen(current => !current)
    }
  }, [compact])

  const toggleInspector = useCallback((): void => {
    setAuxPanel(null)
    if (compact) {
      setInspectorOpen(current => !current)
      setPagesOpen(false)
    } else {
      setInspectorOpen(current => !current)
    }
  }, [compact])

  const toggleAuxPanel = useCallback((panel: 'ocr' | 'form' | 'search'): void => {
    const closing = auxPanel === panel
    setAuxPanel(closing ? null : panel)
    if (!closing) {
      setInspectorOpen(false)
      if (compact) setPagesOpen(false)
    } else if (panel === 'search') {
      setSearchHighlight(null)
    }
  }, [auxPanel, compact])

  const closeAuxPanel = useCallback((): void => {
    setAuxPanel(null)
    setSearchHighlight(null)
  }, [])

  const onMergeFileChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file !== undefined) void mergePdf(file)
  }, [mergePdf])

  const onImageFileChange = useCallback((event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file !== undefined) void insertImage(file)
  }, [insertImage])

  const activeHint = TOOL_DEFS.find(definition => definition.id === tool)?.hint
  const provisionalWidth = targetWidth
  const provisionalHeight = provisionalWidth > 0 && display !== null && display.width > 0
    ? provisionalWidth * (display.height / display.width)
    : 0
  const surfaceWidth = mainRender.size?.width ?? provisionalWidth
  const surfaceHeight = mainRender.size?.height ?? provisionalHeight
  const overlayScale = mainRender.size !== null && display !== null && display.width > 0 ? mainRender.size.width / display.width : 0
  const currentPageNumberLabel = selectedPage === null ? '' : t('editor.pageNumber', { number: selectedPageIndex + 1 })

  const pickExistingText = (run: ExistingTextRun): void => {
    if (selectedPage === null || display === null) return
    const current = docRef.current
    const pageId = selectedPage.id
    const centerX = run.x + run.width / 2
    const centerY = run.baseline - run.fontSize / 2
    const existing = current.project.annotations.find(annotation =>
      annotation.pageId === pageId && annotation.type === 'text' && annotation.sourceItemIndex === run.itemIndex)
      ?? current.project.annotations.find(annotation =>
        annotation.pageId === pageId
        && annotation.type === 'text'
        && annotation.background !== undefined
        && centerX >= annotation.x
        && centerX <= annotation.x + annotation.width
        && centerY >= annotation.y
        && centerY <= annotation.y + annotation.height)
    if (existing !== undefined) {
      newTextAnnotationRef.current = null
      setTool('select')
      setSelectedAnnotationId(existing.id)
      setEditingAnnotationId(existing.id)
      return
    }
    if (annotationLimitReached()) return
    const fontSize = Math.max(4, Math.min(400, Math.round(run.fontSize * 100) / 100))
    const fontFamily = run.fontFamily ?? 'sans'
    const measured = measureCanvasText(run.text, fontSize, run.bold === true, run.italic === true, fontFamily) ?? 0
    const availableWidth = Math.max(8, display.width - Math.max(0, run.x))
    const width = Math.min(availableWidth, Math.max(8, Math.max(run.width, measured + 2)))
    const colors = sampleTextColorsFromCanvas(mainRender.canvasRef.current, display, run)
    const annotation: TextAnnotation = {
      id: newId('an'),
      pageId,
      type: 'text',
      x: run.x,
      y: run.baseline - fontSize * 1.06,
      width,
      height: measureWrappedTextHeight(run.text, width, fontSize, run.bold === true, run.italic === true, fontFamily)
        ?? estimateTextBoxHeight({ text: run.text, width, fontSize }),
      text: run.text,
      fontSize,
      color: colors?.text ?? '#111827',
      background: colors?.background ?? '#ffffff',
      sourceItemIndex: run.itemIndex,
      ...run.bold === true ? { bold: true } : {},
      ...run.italic === true ? { italic: true } : {},
      ...fontFamily !== 'sans' ? { fontFamily } : {},
    }
    commitProject(addAnnotationToProject(current.project, annotation))
    newTextAnnotationRef.current = annotation.id
    setTool('select')
    setSelectedAnnotationId(annotation.id)
    setEditingAnnotationId(annotation.id)
  }

  return (
    <div
      ref={pageRootRef}
      className="pdfs-page pdfs-editor-page"
      data-compact={compact ? 'true' : 'false'}
      data-tiny={tiny ? 'true' : 'false'}
    >
      <header className="pdfs-editor-head">
        <div className="pdfs-editor-head-start">
          <button type="button" className="pdfs-icon-btn" onClick={() => { void requestBack() }} disabled={leaving}
            aria-label={t('action.backToLibrary')} title={t('action.backToLibrary')}>
            {leaving ? <Spinner size={16} /> : <IconBack size={18} />}
          </button>
          <span className="pdfs-editor-mark"><StudioGlyph size={19} /></span>
          <input
            className="pdfs-title-input"
            type="text"
            value={nameDraft}
            maxLength={160}
            aria-label={t('editor.projectName')}
            title={t('editor.projectName')}
            onFocus={() => { nameFocused.current = true }}
            onChange={(event) => { setNameDraft(event.target.value) }}
            onBlur={commitName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                event.currentTarget.blur()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                skipNameCommit.current = true
                setNameDraft(docRef.current.project.name)
                event.currentTarget.blur()
              }
            }}
          />
          {!showHeadLabels && doc.saveState === 'error' && (
            <button
              type="button"
              className="pdfs-save-status is-error"
              onClick={retrySave}
              title={doc.saveError ?? t('editor.saveFailed')}
              aria-label={t('editor.saveFailed')}
            >
              <SaveStatusIcon state={doc.saveState} dirty={doc.dirty} />
            </button>
          )}
          {!showHeadLabels && doc.saveState !== 'error' && (
            <span
              className={`pdfs-save-status${doc.saveState === 'conflict' ? ' is-error' : ''}`}
              role="status"
              aria-live="polite"
              title={doc.saveState === 'conflict' ? t('editor.conflictStatus') : doc.dirty ? t('editor.saving') : t('editor.saved')}
              aria-label={doc.saveState === 'conflict' ? t('editor.conflictStatus') : doc.dirty ? t('editor.saving') : t('editor.saved')}
            >
              <SaveStatusIcon state={doc.saveState} dirty={doc.dirty} />
            </span>
          )}
          {showHeadLabels && <SaveStatus doc={doc} t={t} onRetry={retrySave} />}
        </div>
        <div className="pdfs-editor-head-end">
          <button type="button" className={`pdfs-icon-btn${pagesOpen ? ' is-active' : ''}`} aria-label={t('editor.pagesPanel')} title={t('editor.pagesPanel')}
            aria-pressed={pagesOpen} onClick={togglePages}>
            <IconPages size={18} />
          </button>
          <button type="button" className={`pdfs-icon-btn${inspectorOpen ? ' is-active' : ''}`} aria-label={t('editor.inspector')} title={t('editor.inspector')}
            aria-pressed={inspectorOpen} onClick={toggleInspector}>
            <IconInspector size={18} />
          </button>
          <span className="pdfs-head-divider" aria-hidden="true" />
          <button type="button" className={`pdfs-icon-btn${auxPanel === 'search' ? ' is-active' : ''}`} aria-label={t('panel.search')} title={t('panel.search')}
            aria-pressed={auxPanel === 'search'} onClick={() => { toggleAuxPanel('search') }}>
            <IconSearch size={18} />
          </button>
          <button type="button" className={`pdfs-icon-btn${auxPanel === 'ocr' ? ' is-active' : ''}`} aria-label={t('panel.ocr')} title={t('panel.ocr')}
            aria-pressed={auxPanel === 'ocr'} onClick={() => { toggleAuxPanel('ocr') }}>
            <IconOcr size={18} />
          </button>
          <button type="button" className={`pdfs-icon-btn${auxPanel === 'form' ? ' is-active' : ''}`} aria-label={t('panel.forms')} title={t('panel.forms')}
            aria-pressed={auxPanel === 'form'} onClick={() => { toggleAuxPanel('form') }}>
            <IconForm size={18} />
          </button>
          <span className="pdfs-head-divider" aria-hidden="true" />
          <button type="button" className="pdfs-icon-btn" aria-label={t('editor.undo')} title={t('editor.undo')}
            disabled={doc.past.length === 0} onClick={() => { dispatch({ type: 'undo' }) }}>
            <IconUndo size={18} />
          </button>
          <button type="button" className="pdfs-icon-btn" aria-label={t('editor.redo')} title={t('editor.redo')}
            disabled={doc.future.length === 0} onClick={() => { dispatch({ type: 'redo' }) }}>
            <IconRedo size={18} />
          </button>
          <span className="pdfs-head-divider" aria-hidden="true" />
          {redactionCount > 0 && (
            <button type="button" className="pdfs-btn pdfs-btn-danger-soft pdfs-btn-small pdfs-head-redact" onClick={() => { setApplyRedactionsOpen(true) }}
              aria-label={`${t('inspector.applyRedactions')} (${redactionCount})`} title={`${t('inspector.applyRedactions')} (${redactionCount})`}>
              <IconRedact size={15} />
              <span className="pdfs-head-redact-count">{redactionCount}</span>
            </button>
          )}
          <button type="button" className="pdfs-btn pdfs-btn-ghost pdfs-head-details" onClick={() => { setDetailsOpen(true) }}
            aria-label={t('editor.details')} title={t('editor.details')}>
            <IconInfo size={17} />
            {showHeadLabels && <span>{t('editor.details')}</span>}
          </button>
          <button type="button" className="pdfs-btn pdfs-btn-primary pdfs-head-export" onClick={() => { void exportPdf() }}
            disabled={exporting || pages.length === 0 || doc.saveState === 'conflict'}
            aria-label={t('editor.exportPdf')} title={t('editor.exportPdf')}>
            {exporting ? <Spinner size={15} /> : <IconDownload size={16} />}
            {showHeadLabels && <span>{exporting ? t('editor.exporting') : t('editor.export')}</span>}
          </button>
        </div>
      </header>

      {doc.saveState === 'conflict' && (
        <div className="pdfs-conflict-bar" role="alert">
          <div className="pdfs-conflict-copy">
            <strong>{t('editor.conflictTitle')}</strong>
            <span>{t('editor.conflictBody')}</span>
          </div>
          <div className="pdfs-conflict-actions">
            <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" onClick={() => { void reloadLatest() }} disabled={resolvingConflict}>
              {t('editor.reloadLatest')}
            </button>
            <button type="button" className="pdfs-btn pdfs-btn-primary pdfs-btn-small" onClick={() => { void keepMine() }} disabled={resolvingConflict}>
              {resolvingConflict ? <Spinner size={14} /> : null}{t('editor.keepMine')}
            </button>
          </div>
        </div>
      )}
      {doc.saveState === 'error' && (
        <div className="pdfs-error-bar" role="alert">
          <div className="pdfs-conflict-copy">
            <strong>{t('editor.saveFailedTitle')}</strong>
            <span>{doc.saveError ?? t('editor.saveFailed')}</span>
          </div>
          <div className="pdfs-conflict-actions">
            {doc.saveErrorCode === 'PROJECT_NOT_FOUND'
              ? <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" onClick={() => {
                discardOnUnmountRef.current = true
                cachedDrafts.delete(projectId)
                onBack()
              }}>{t('action.backToLibrary')}</button>
              : <button type="button" className="pdfs-btn pdfs-btn-primary pdfs-btn-small" onClick={retrySave}>{t('action.retry')}</button>}
          </div>
        </div>
      )}

      <div className="pdfs-editor-body">
        {compact && pagesOpen && (
          <button type="button" className="pdfs-scrim" aria-label={t('editor.sidePanelScrim')} onClick={() => { setPagesOpen(false) }} />
        )}
        {compact && auxPanel !== null && (
          <button type="button" className="pdfs-scrim" aria-label={t('editor.sidePanelScrim')} onClick={closeAuxPanel} />
        )}
        {pagesOpen && (
          <aside className={`pdfs-sidebar pdfs-pages-sidebar${compact ? ' pdfs-sidebar-overlay pdfs-sidebar-left' : ''}`}>
            <PagesSidebar
              t={t}
              pages={pages}
              selectedPageId={selectedPage?.id ?? null}
              previewDoc={previewReady ? preview.doc : null}
              importing={importingPdf}
              onSelectPage={selectPage}
              onImportClick={() => { mergeInput.current?.click() }}
              onAddBlank={addBlankPage}
              onMovePage={movePage}
              onClose={() => { setPagesOpen(false) }}
            />
          </aside>
        )}

        <section className="pdfs-workbench">
          <div className="pdfs-tool-strip" role="toolbar" aria-label={t('editor.toolsLabel')}>
            {TOOL_DEFS.map(definition => {
              const Icon = definition.Icon
              const active = tool === definition.id
              return (
                <button
                  key={definition.id}
                  type="button"
                  className={`pdfs-tool-btn${active ? ' is-active' : ''}`}
                  aria-label={t(definition.label)}
                  aria-pressed={active}
                  aria-keyshortcuts={definition.shortcut}
                  title={`${t(definition.label)} (${definition.shortcut})`}
                  disabled={pages.length === 0}
                  onClick={() => { chooseTool(definition.id) }}
                >
                  <Icon size={17} />
                  <span>{t(definition.label)}</span>
                </button>
              )
            })}
          </div>

          <div className="pdfs-viewer" ref={setViewerRef}>
            {pages.length === 0 ? (
              <div className="pdfs-viewer-empty">
                <span className="pdfs-empty-page-icon"><IconUpload size={26} /></span>
                <h2>{t('editor.noPagesTitle')}</h2>
                <p>{t('editor.noPagesBody')}</p>
                <div className="pdfs-empty-actions">
                  <button type="button" className="pdfs-btn pdfs-btn-primary" onClick={() => { mergeInput.current?.click() }} disabled={importingPdf}>
                    {importingPdf ? <Spinner size={15} /> : <IconUpload size={16} />}{t('pages.import')}
                  </button>
                  <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={addBlankPage}>
                    <IconPlus size={16} />{t('editor.addBlank')}
                  </button>
                </div>
              </div>
            ) : preview.status === 'blocked' && !previewReady ? (
              <div className="pdfs-viewer-message" role="status" aria-live="polite">
                <IconAlert size={26} />
                <h2>{doc.saveState === 'conflict' ? t('editor.conflictStatus') : t('editor.saveFailedTitle')}</h2>
                <p>{t('editor.previewBlocked')}</p>
                {doc.saveState === 'error' && doc.saveErrorCode !== 'PROJECT_NOT_FOUND' && (
                  <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={retrySave}>
                    {t('action.retry')}
                  </button>
                )}
              </div>
            ) : preview.status === 'error' && !previewReady ? (
              <div className="pdfs-viewer-message" role="alert">
                <IconAlert size={26} />
                <h2>{t('editor.previewError')}</h2>
                <p>{preview.error ?? t('error.default')}</p>
                <button type="button" className="pdfs-btn pdfs-btn-secondary" onClick={() => { setPreviewAttempt(value => value + 100) }}>
                  {t('editor.previewRetry')}
                </button>
              </div>
            ) : !previewReady ? (
              <div className="pdfs-viewer-message" role="status" aria-live="polite">
                <Spinner size={26} label={t('editor.pagePreviewLoading')} />
                <p>{t('editor.pagePreviewLoading')}</p>
              </div>
            ) : selectedPage === null || display === null ? (
              <div className="pdfs-viewer-message"><p>{t('editor.noPagesBody')}</p></div>
            ) : (
              <div className="pdfs-canvas-scroll">
                <div className="pdfs-canvas-pad">
                  <div className="pdfs-page-surface" style={{ width: `${surfaceWidth}px`, height: `${surfaceHeight}px` }}>
                    <canvas ref={mainRender.canvasRef} className="pdfs-canvas" aria-label={currentPageNumberLabel} />
                    {mainRender.size !== null && overlayScale > 0 && (
                      <AnnotationLayer
                        t={t}
                        projectId={projectId}
                        page={selectedPage}
                        scale={overlayScale}
                        annotations={pageAnnotations}
                        selectedId={selectedAnnotationId}
                        editingId={editingAnnotationId}
                        tool={tool}
                        defaults={defaults}
                        interactive={mainRender.error === null}
                        onSelect={setSelectedAnnotationId}
                        onStartEdit={startTextEdit}
                        onCancelEdit={cancelTextEdit}
                        onFinishEdit={finishTextEdit}
                        onCreateText={createText}
                        onCreateHighlight={createHighlight}
                        onCreateRect={createRect}
                        onCreateInk={createInk}
                        onCreateStrike={createStrike}
                        onCreateUnderline={createUnderline}
                        onCreateRedact={createRedact}
                        onCreateNote={createNote}
                        onRequestImage={requestImage}
                        onCommitAnnotation={annotation => { changeSelectedAnnotation(annotation) }}
                      />
                    )}
                    {searchHighlight !== null && selectedPage !== null && searchHighlight.pageId === selectedPage.id && overlayScale > 0 && (
                      <div className="pdfs-search-overlay" aria-hidden="true">
                        {searchHighlight.rects.map((rect, index) => (
                          <span
                            key={`${rect.x}:${rect.y}:${index}`}
                            className="pdfs-search-hit"
                            style={{
                              left: `${rect.x * overlayScale}px`,
                              top: `${rect.y * overlayScale}px`,
                              width: `${Math.max(1, rect.width * overlayScale)}px`,
                              height: `${Math.max(1, rect.height * overlayScale)}px`,
                            }}
                          />
                        ))}
                      </div>
                    )}
                    {mainRender.size !== null && overlayScale > 0 && tool === 'edit-text' && previewReady && mainRender.error === null && (
                      <div className="pdfs-text-runs" role="group" aria-label={t('editor.editTextRuns')}>
                        {existingTextStatus === 'error' && (
                          <div className="pdfs-text-runs-status" role="status">{t('editor.textLayerError')}</div>
                        )}
                        {existingTextStatus === 'ready' && existingTextRuns.length === 0 && (
                          <div className="pdfs-text-runs-status" role="status">{t('editor.noEditableText')}</div>
                        )}
                        {existingTextStatus === 'ready' && existingTextRuns.map(run => (
                          <button
                            key={`${run.itemIndex}:${run.x}:${run.baseline}`}
                            type="button"
                            className="pdfs-text-run"
                            aria-label={t('editor.editTextRun', { text: run.text.slice(0, 100) })}
                            title={run.text.length > 100 ? `${run.text.slice(0, 100)}…` : run.text}
                            style={{
                              left: `${run.x * overlayScale}px`,
                              top: `${(run.baseline - run.fontSize * 1.06) * overlayScale}px`,
                              width: `${Math.max(8, run.width) * overlayScale}px`,
                              height: `${run.fontSize * 1.35 * overlayScale}px`,
                            }}
                            onPointerDown={event => { event.stopPropagation() }}
                            onClick={event => {
                              event.stopPropagation()
                              pickExistingText(run)
                            }}
                          />
                        ))}
                      </div>
                    )}
                    {mainRender.error !== null && (
                      <div className="pdfs-page-error" role="alert">
                        <p>{t('editor.previewError')}</p>
                        <button type="button" className="pdfs-btn pdfs-btn-secondary pdfs-btn-small" onClick={() => { setPageRenderAttempt(value => value + 1) }}>
                          {t('editor.previewRetry')}
                        </button>
                      </div>
                    )}
                    {mainRender.size === null && mainRender.error === null && (
                      <div className="pdfs-page-loading" role="status" aria-live="polite"><Spinner size={20} /></div>
                    )}
                    {activeHint !== undefined && tool !== 'select' && mainRender.error === null && (
                      <div className="pdfs-tool-hint" aria-live="polite">{t(activeHint)}</div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {pages.length > 0 && (
            <div className="pdfs-page-bar" role="group" aria-label={currentPageNumberLabel}>
              <button type="button" className="pdfs-icon-btn" aria-label={t('editor.previousPage')} title={t('editor.previousPage')}
                disabled={selectedPageIndex <= 0} onClick={() => { const previous = pages[selectedPageIndex - 1]; if (previous !== undefined) selectPage(previous.id) }}>
                <IconChevronLeft size={18} />
              </button>
              <span className="pdfs-page-bar-label">{t('editor.pageOf', { current: selectedPageIndex + 1, total: pages.length })}</span>
              <button type="button" className="pdfs-icon-btn" aria-label={t('editor.nextPage')} title={t('editor.nextPage')}
                disabled={selectedPageIndex < 0 || selectedPageIndex >= pages.length - 1} onClick={() => { const next = pages[selectedPageIndex + 1]; if (next !== undefined) selectPage(next.id) }}>
                <IconChevronRight size={18} />
              </button>
              <span className="pdfs-head-divider" aria-hidden="true" />
              <button type="button" className="pdfs-icon-btn" aria-label={t('editor.zoomOut')} title={t('editor.zoomOut')}
                disabled={zoom <= 0.5} onClick={() => { setZoom(value => Math.max(0.5, Math.round((value - 0.15) * 100) / 100)) }}>
                <span className="pdfs-minus-glyph" aria-hidden="true">−</span>
              </button>
              <span className="pdfs-zoom-label">{t('editor.zoomValue', { value: Math.round(zoom * 100) })}</span>
              <button type="button" className="pdfs-icon-btn" aria-label={t('editor.zoomIn')} title={t('editor.zoomIn')}
                disabled={zoom >= 3} onClick={() => { setZoom(value => Math.min(3, Math.round((value + 0.15) * 100) / 100)) }}>
                <IconPlus size={16} />
              </button>
              <button type="button" className="pdfs-fit-btn" title={t('editor.zoomFit')} aria-label={t('editor.zoomFit')}
                onClick={() => { setZoom(1) }}>{t('editor.zoomFit')}</button>
            </div>
          )}
        </section>

        {inspectorOpen && auxPanel === null && (
          <aside className={`pdfs-sidebar pdfs-inspector-sidebar${compact ? ' pdfs-sidebar-overlay pdfs-sidebar-right' : ''}`}>
            <Inspector
              t={t}
              tool={tool}
              selected={selectedAnnotation}
              defaults={defaults}
              page={selectedPage}
              pageIndex={selectedPageIndex}
              pageCount={pages.length}
              annotationCount={project.annotations.length}
              editing={editingAnnotationId !== null}
              onClose={() => { setInspectorOpen(false) }}
              onChangeSelected={changeSelectedAnnotation}
              onChangeDefaults={setDefaultsSafe}
              onDeleteSelected={deleteSelectedAnnotation}
              onEditText={() => { if (selectedAnnotation?.type === 'text') startTextEdit(selectedAnnotation.id) }}
              onPickImage={pickImageFromInspector}
              onRotatePage={rotatePage}
              onMovePage={moveSelectedPage}
              onDuplicatePage={duplicateSelectedPage}
              onDeletePage={() => { setPageDeleteOpen(true) }}
              onAddBlankPage={addBlankPage}
              onOpenDetails={() => { setDetailsOpen(true) }}
              onApplyRedactions={() => { setApplyRedactionsOpen(true) }}
              redactionCount={redactionCount}
            />
          </aside>
        )}
        {auxPanel !== null && (
          <aside className={`pdfs-sidebar pdfs-inspector-sidebar pdfs-aux-sidebar${compact ? ' pdfs-sidebar-overlay pdfs-sidebar-right' : ''}`}>
            {auxPanel === 'ocr' && (
              <OcrPanel
                t={t}
                project={project}
                selectedPageId={selectedPage?.id ?? null}
                onRunOcr={runOcrFromPanel}
                onClearOcr={clearOcrFromPanel}
                onClose={closeAuxPanel}
              />
            )}
            {auxPanel === 'form' && (
              <FormPanel
                t={t}
                project={project}
                selectedPageId={selectedPage?.id ?? null}
                onSelectPage={selectPage}
                onChangeField={changeFormField}
                onRefresh={refreshFormFromPanel}
                onClose={closeAuxPanel}
              />
            )}
            {auxPanel === 'search' && (
              <SearchPanel
                t={t}
                project={project}
                selectedPageId={selectedPage?.id ?? null}
                pageIds={searchPageIds}
                previewDoc={previewReady ? preview.doc : null}
                onSelectPage={selectPage}
                onHighlight={setSearchHighlight}
                onClose={closeAuxPanel}
              />
            )}
          </aside>
        )}
      </div>

      <input ref={mergeInput} className="pdfs-visually-hidden" type="file" accept="application/pdf,.pdf" onChange={onMergeFileChange} tabIndex={-1} aria-hidden="true" />
      <input ref={imageInput} className="pdfs-visually-hidden" type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" onChange={onImageFileChange} tabIndex={-1} aria-hidden="true" />

      {detailsOpen && (
        <DetailsDialog
          t={t}
          project={project}
          onClose={() => { setDetailsOpen(false) }}
          onSave={saveDetails}
          onDelete={() => {
            setDetailsOpen(false)
            setDeleteOpen(true)
          }}
        />
      )}

      <Dialog
        open={deleteOpen}
        title={t('details.deleteTitle')}
        onClose={() => { if (!deleting) setDeleteOpen(false) }}
        closeLabel={t('action.close')}
        size="small"
        footer={(
          <>
            <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => { setDeleteOpen(false) }} disabled={deleting}>{t('action.cancel')}</button>
            <button type="button" className="pdfs-btn pdfs-btn-danger" onClick={() => { void confirmDeleteProject() }} disabled={deleting}>
              {deleting ? <Spinner size={15} /> : <IconTrash size={16} />}{t('details.deleteConfirm')}
            </button>
          </>
        )}
      >
        <p>{t('details.deleteBody', { name: project.name })}</p>
      </Dialog>

      <Dialog
        open={pageDeleteOpen}
        title={t('inspector.deletePageTitle')}
        onClose={() => { setPageDeleteOpen(false) }}
        closeLabel={t('action.close')}
        size="small"
        footer={(
          <>
            <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => { setPageDeleteOpen(false) }}>
              {t('action.cancel')}
            </button>
            <button type="button" className="pdfs-btn pdfs-btn-danger" onClick={() => { setPageDeleteOpen(false); deleteSelectedPage() }}>
              {t('action.delete')}
            </button>
          </>
        )}
      >
        <p>{t('inspector.deletePageBody')}</p>
      </Dialog>

      <Dialog
        open={applyRedactionsOpen}
        title={t('redact.title')}
        onClose={() => { if (!applyingRedactions) setApplyRedactionsOpen(false) }}
        closeLabel={t('action.close')}
        size="small"
        footer={(
          <>
            <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => { setApplyRedactionsOpen(false) }} disabled={applyingRedactions}>
              {t('action.cancel')}
            </button>
            <button type="button" className="pdfs-btn pdfs-btn-danger" onClick={() => { void applyRedactionsNow() }} disabled={applyingRedactions}>
              {applyingRedactions ? <Spinner size={15} /> : <IconRedact size={16} />}{t('redact.confirm')}
            </button>
          </>
        )}
      >
        <p>{t('redact.body', { count: redactionCount })}</p>
      </Dialog>

      <Dialog
        open={leaveConfirmOpen}
        title={t('editor.leaveTitle')}
        onClose={() => { setLeaveConfirmOpen(false) }}
        closeLabel={t('action.close')}
        size="small"
        footer={(
          <>
            <button type="button" className="pdfs-btn pdfs-btn-ghost" onClick={() => { setLeaveConfirmOpen(false) }}>
              {t('editor.leaveStay')}
            </button>
            <button type="button" className="pdfs-btn pdfs-btn-danger" onClick={() => {
              discardOnUnmountRef.current = true
              setLeaveConfirmOpen(false)
              cachedDrafts.delete(projectId)
              onBack()
            }}>
              {t('editor.leaveConfirm')}
            </button>
          </>
        )}
      >
        <p>{t('editor.leaveBody')}</p>
      </Dialog>

      <ToastView toast={toast} onDismiss={dismissToast} dismissLabel={t('toast.dismiss')} />
    </div>
  )
}

function SaveStatusIcon({ state, dirty }: { state: SaveState; dirty: boolean }) {
  if (state === 'error' || state === 'conflict') return <IconAlert size={15} />
  if (!dirty && state === 'saved') return <IconCheck size={15} />
  return <Spinner size={13} />
}

function SaveStatus({ doc, t, onRetry }: { doc: DocState; t: PdfStudioTranslate; onRetry: () => void }) {
  if (doc.saveState === 'conflict') {
    return <span className="pdfs-save-status is-error" title={t('editor.conflictStatus')}><IconAlert size={15} /><span>{t('editor.conflictStatus')}</span></span>
  }
  if (doc.saveState === 'error') {
    return (
      <button type="button" className="pdfs-save-status is-error" onClick={onRetry} title={doc.saveError ?? t('editor.saveFailed')}>
        <IconAlert size={15} /><span>{t('editor.saveFailed')}</span>
      </button>
    )
  }
  if (!doc.dirty && doc.saveState === 'saved') {
    return <span className="pdfs-save-status" role="status" aria-live="polite"><IconCheck size={15} /><span>{t('editor.saved')}</span></span>
  }
  return <span className="pdfs-save-status" role="status" aria-live="polite"><Spinner size={13} /><span>{t('editor.saving')}</span></span>
}
