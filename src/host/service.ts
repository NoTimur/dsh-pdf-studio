/** Host-side PDF Studio storage, uploads, previews, exports, and conflict-safe edits. */
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, join, resolve } from 'node:path'
import { PdfStudioError, errorMessage } from '../shared/errors'
import {
  A4_HEIGHT,
  A4_WIDTH,
  MAX_PAGES,
  MAX_PDF_BYTES,
  MAX_PROJECT_JSON_BYTES,
  type FormField,
  type OcrPage,
  type PageInfo,
  type Project,
  type ProjectDraft,
  type ProjectSummary,
  type RedactAnnotation,
  type SourceInfo,
} from '../shared/types'
import {
  addSourcePages,
  appendSourcePages,
  draftOf,
  exportFileName,
  flattenPageToImage,
  isRecord,
  newId,
  pageDisplaySize,
  pagesForSource,
  removeOcr as removeOcrEntries,
  replaceFormFields,
  setOcrPage,
  validateDraft,
} from '../shared/model'
import {
  buildProjectPdf,
  detectUploadKind,
  imageMetadata,
  inspectPdf,
} from './pdf'
import { extractFormFields, fillAndFlattenSource } from './forms'
import { parseOcrLanguage, recognizePage } from './ocr'
import { paintRasterBoxes, rasterizeBlankPage, rasterizeImagePage, rasterizePdfPage, type RasterizedPage } from './render'

const OCR_DPI = 300
const REDACTION_DPI = 200

const PROJECT_ID_PATTERN = /^prj_[a-z0-9]{8,32}$/
const SOURCE_ID_PATTERN = /^src_[a-z0-9]{8,32}$/

export interface ImportedSource {
  source: SourceInfo
  pages: PageInfo[]
  /** Fillable fields discovered while importing a PDF (also merged into `project` when attached). */
  form?: FormField[]
  /** Present when the import was made in attach mode. */
  project?: Project
}

export interface ExportResult {
  bytes: Uint8Array
  filename: string
}

export interface BuildDependencies {
  readSource: (sourceId: string) => Promise<Uint8Array>
}

function nowIso(): string {
  return new Date().toISOString()
}

function cleanUploadName(name: string, kind: 'pdf' | 'image'): string {
  const base = basename(name.replaceAll('\\', '/')).replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (base === '') return kind === 'pdf' ? 'document.pdf' : 'image'
  return base.slice(0, 200)
}

function summarize(project: Project): ProjectSummary {
  return {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    revision: project.revision,
    pageCount: project.pages.length,
    annotationCount: project.annotations.length,
    sourceCount: project.sources.length,
    bytes: project.sources.reduce((total, source) => total + source.size, 0),
    thumbnailPageId: project.pages[0]?.id ?? null,
  }
}

function ensureProjectId(projectId: string): string {
  if (!PROJECT_ID_PATTERN.test(projectId)) throw new PdfStudioError('PROJECT_NOT_FOUND', 'Project not found.')
  return projectId
}

function ensureSourceId(sourceId: string): string {
  if (!SOURCE_ID_PATTERN.test(sourceId)) throw new PdfStudioError('SOURCE_NOT_FOUND', 'Source not found.')
  return sourceId
}

function contentTypeForSource(source: SourceInfo, bytes: Uint8Array): string {
  if (source.kind === 'pdf') return 'application/pdf'
  return imageMetadata(bytes).mime
}

export class PdfStudioService {
  readonly root: string

  private readonly locks = new Map<string, Promise<void>>()
  private readonly warnings: string[] = []

  constructor(options: { root: string }) {
    this.root = resolve(options.root)
  }

  /** Warnings collected while scanning the library (corrupt project directories and similar). */
  getWarnings(): readonly string[] {
    return this.warnings
  }

  private projectsDirectory(): string {
    return join(this.root, 'projects')
  }

  private projectDirectory(projectId: string): string {
    return join(this.projectsDirectory(), ensureProjectId(projectId))
  }

  private projectFile(projectId: string): string {
    return join(this.projectDirectory(projectId), 'project.json')
  }

  private sourceDirectory(projectId: string): string {
    return join(this.projectDirectory(projectId), 'sources')
  }

  private sourceFile(projectId: string, sourceId: string, kind: SourceInfo['kind']): string {
    return join(this.sourceDirectory(projectId), `${ensureSourceId(sourceId)}.${kind === 'pdf' ? 'pdf' : 'img'}`)
  }

  private async ensureProjectDirectory(projectId: string): Promise<void> {
    await mkdir(this.sourceDirectory(projectId), { recursive: true })
  }

  private async atomicWrite(path: string, data: string | Uint8Array): Promise<void> {
    const temporary = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
    await writeFile(temporary, data)
    await rename(temporary, path)
  }

  /** Serialize mutations of one project inside this process so tools and HTTP writes cannot interleave. */
  private async withLock<T>(projectId: string, operation: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(projectId) ?? Promise.resolve()
    let release!: () => void
    const gate = new Promise<void>((resolveGate) => { release = resolveGate })
    const chained = previous.then(() => gate)
    this.locks.set(projectId, chained)
    await previous
    try {
      return await operation()
    } finally {
      release()
      if (this.locks.get(projectId) === chained) this.locks.delete(projectId)
    }
  }

  private async readStoredProject(projectId: string): Promise<Project> {
    let text: string
    try {
      text = await readFile(this.projectFile(projectId), 'utf8')
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new PdfStudioError('PROJECT_NOT_FOUND', 'Project not found.')
      }
      throw error
    }
    let raw: unknown
    try {
      raw = JSON.parse(text)
    } catch (error) {
      throw new PdfStudioError('INTERNAL', `Project "${projectId}" has a corrupt project.json: ${errorMessage(error)}`)
    }
    if (!isRecord(raw)) throw new PdfStudioError('INTERNAL', `Project "${projectId}" has an invalid project.json.`)
    let draft: ProjectDraft
    try {
      draft = validateDraft(raw)
    } catch (error) {
      throw new PdfStudioError('INTERNAL', `Project "${projectId}" failed validation: ${errorMessage(error)}`)
    }
    return {
      id: projectId,
      name: draft.name,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : nowIso(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : nowIso(),
      revision: typeof raw.revision === 'number' && Number.isInteger(raw.revision) && raw.revision >= 0 ? raw.revision : 0,
      sources: draft.sources,
      pages: draft.pages,
      annotations: draft.annotations,
      meta: draft.meta,
      ...draft.ocr === undefined ? {} : { ocr: draft.ocr },
      ...draft.form === undefined ? {} : { form: draft.form },
    }
  }

  private async writeProject(project: Project): Promise<Project> {
    await this.ensureProjectDirectory(project.id)
    const json = JSON.stringify(project, null, 2)
    if (Buffer.byteLength(json, 'utf8') > MAX_PROJECT_JSON_BYTES) {
      throw new PdfStudioError('TOO_LARGE', 'This project has too many annotations to save. Export it, then start a new project.')
    }
    await this.atomicWrite(this.projectFile(project.id), json)
    return project
  }

  async getProject(projectId: string): Promise<Project> {
    return this.readStoredProject(projectId)
  }

  async list(): Promise<ProjectSummary[]> {
    let entries: string[]
    try {
      entries = await readdir(this.projectsDirectory())
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    const projects: ProjectSummary[] = []
    for (const entry of entries) {
      if (!PROJECT_ID_PATTERN.test(entry)) continue
      try {
        projects.push(summarize(await this.readStoredProject(entry)))
      } catch (error) {
        this.warnings.push(`Skipped project "${entry}": ${errorMessage(error)}`)
      }
    }
    return projects.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  }

  /** Create an empty project; `blankPage` adds one A4 page ready for editing. */
  async createProject(name: string, options: { blankPage?: boolean } = {}): Promise<Project> {
    const draftInput = {
      name,
      sources: [],
      pages: options.blankPage === false ? [] : [{
        id: newId('pg'),
        sourceId: null,
        sourcePageIndex: 0,
        rotation: 0,
        width: A4_WIDTH,
        height: A4_HEIGHT,
      }],
      annotations: [],
      meta: {},
    }
    const draft = validateDraft(draftInput)
    const timestamp = nowIso()
    const project: Project = {
      id: newId('prj'),
      ...draft,
      revision: 1,
      createdAt: timestamp,
      updatedAt: timestamp,
    }
    return this.writeProject(project)
  }

  /** Replace the editable project state when the caller's revision is current. */
  async saveProject(projectId: string, draftInput: unknown, expectedRevision: number): Promise<Project> {
    ensureProjectId(projectId)
    return this.withLock(projectId, async () => {
      const existing = await this.readStoredProject(projectId)
      if (existing.revision !== expectedRevision) {
        throw new PdfStudioError('CONFLICT', 'This project changed in another tab or through an agent. Reload it to see the latest version.')
      }
      const draft = validateDraft(draftInput)
      for (const source of draft.sources) {
        let info
        try {
          info = await stat(this.sourceFile(projectId, source.id, source.kind))
        } catch {
          throw new PdfStudioError('INVALID_PROJECT', `Source "${source.name}" has not been uploaded.`)
        }
        if (!info.isFile()) throw new PdfStudioError('INVALID_PROJECT', `Source "${source.name}" is not a file.`)
      }
      const project: Project = {
        id: projectId,
        ...draft,
        revision: existing.revision + 1,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      }
      return this.writeProject(project)
    })
  }

  /**
   * Apply one atomic in-process mutation, used by agent tools. The mutator receives the latest draft.
   * External browser saves use optimistic revisions, so a concurrent browser tab is still told about conflicts.
   */
  async mutateProject(projectId: string, mutator: (draft: ProjectDraft) => ProjectDraft | Promise<ProjectDraft>): Promise<Project> {
    ensureProjectId(projectId)
    return this.withLock(projectId, async () => {
      const existing = await this.readStoredProject(projectId)
      const next = await mutator(draftOf(existing))
      const draft = validateDraft(next)
      const project: Project = {
        id: projectId,
        ...draft,
        revision: existing.revision + 1,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      }
      return this.writeProject(project)
    })
  }

  async deleteProject(projectId: string): Promise<void> {
    ensureProjectId(projectId)
    await this.withLock(projectId, async () => {
      try {
        await stat(this.projectFile(projectId))
      } catch {
        throw new PdfStudioError('PROJECT_NOT_FOUND', 'Project not found.')
      }
      await rm(this.projectDirectory(projectId), { recursive: true, force: true })
    })
  }

  /** Read the bytes of one uploaded source. */
  async readSource(projectId: string, sourceId: string): Promise<{ source: SourceInfo; bytes: Uint8Array; contentType: string }> {
    ensureProjectId(projectId)
    ensureSourceId(sourceId)
    const project = await this.readStoredProject(projectId)
    const source = project.sources.find(candidate => candidate.id === sourceId)
    if (source !== undefined) {
      const bytes = await readFile(this.sourceFile(projectId, source.id, source.kind))
      return { source, bytes, contentType: contentTypeForSource(source, bytes) }
    }
    // The editor uploads a source before it saves the draft that references it. Let the live image
    // preview read that just-uploaded file from this project's source directory.
    for (const kind of ['pdf', 'image'] as const) {
      let bytes: Uint8Array
      try {
        bytes = await readFile(this.sourceFile(projectId, sourceId, kind))
      } catch {
        continue
      }
      if (kind === 'pdf') {
        if (detectUploadKind(bytes) !== 'pdf') continue
        return {
          source: { id: sourceId, name: `document-${sourceId.slice(-6)}.pdf`, kind: 'pdf', size: bytes.length },
          bytes,
          contentType: 'application/pdf',
        }
      }
      let meta
      try {
        meta = imageMetadata(bytes)
      } catch {
        continue
      }
      return {
        source: {
          id: sourceId,
          name: `image-${sourceId.slice(-6)}.png`,
          kind: 'image',
          size: bytes.length,
          width: meta.dimensions.width,
          height: meta.dimensions.height,
        },
        bytes,
        contentType: meta.mime,
      }
    }
    throw new PdfStudioError('SOURCE_NOT_FOUND', 'Source not found in this project.')
  }

  private async readSourceBytes(projectId: string, sourceId: string): Promise<Uint8Array> {
    const source = (await this.readStoredProject(projectId)).sources.find(candidate => candidate.id === sourceId)
    if (source === undefined) throw new PdfStudioError('SOURCE_NOT_FOUND', `Source "${sourceId}" was not found in this project.`)
    return readFile(this.sourceFile(projectId, source.id, source.kind))
  }

  /**
   * Store an uploaded PDF or image. `attach` is false for the browser editor, which adds the returned
   * source/pages to its own draft and saves atomically; tools attach immediately.
   */
  async importSource(projectId: string, rawBytes: Uint8Array, originalName: string, attach: boolean): Promise<ImportedSource> {
    ensureProjectId(projectId)
    const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes)
    if (bytes.byteLength === 0) throw new PdfStudioError('BAD_REQUEST', 'The uploaded file is empty.')
    if (bytes.byteLength > MAX_PDF_BYTES) throw new PdfStudioError('TOO_LARGE', 'Files larger than 128 MB are not supported.')
    return this.withLock(projectId, async () => {
      const existing = await this.readStoredProject(projectId)
      const kind = detectUploadKind(bytes)
      const name = cleanUploadName(originalName, kind)
      let source: SourceInfo
      let pages: PageInfo[] = []
      let extractedForm: FormField[] = []
      if (kind === 'pdf') {
        const inspection = await inspectPdf(bytes)
        if (inspection.pageCount === 0) throw new PdfStudioError('INVALID_PDF', 'This PDF has no pages.')
        if (inspection.pageCount > MAX_PAGES) {
          throw new PdfStudioError('TOO_LARGE', `PDFs with more than ${MAX_PAGES} pages are not supported.`)
        }
        source = {
          id: newId('src'),
          name,
          kind: 'pdf',
          size: bytes.byteLength,
          pageCount: inspection.pageCount,
        }
        pages = pagesForSource(source, inspection.pages)
        extractedForm = await extractFormFields(bytes, source.id, pages)
      } else {
        const meta = imageMetadata(bytes)
        source = {
          id: newId('src'),
          name,
          kind: 'image',
          size: bytes.byteLength,
          width: meta.dimensions.width,
          height: meta.dimensions.height,
        }
      }
      await this.ensureProjectDirectory(projectId)
      await this.atomicWrite(this.sourceFile(projectId, source.id, source.kind), bytes)
      if (!attach) return { source, pages, ...extractedForm.length === 0 ? {} : { form: extractedForm } }

      const baseDraft = draftOf(existing)
      let nextDraft: ProjectDraft = kind === 'pdf'
        ? appendSourcePages(baseDraft, source, pages)
        : { ...baseDraft, sources: [...existing.sources, source] }
      if (extractedForm.length > 0) {
        // Field names are the project-wide key; keep the first field of a duplicated name.
        const known = new Set((existing.form ?? []).map(field => field.name))
        const fresh = extractedForm.filter(field => !known.has(field.name))
        if (fresh.length > 0) nextDraft = { ...nextDraft, form: [...(existing.form ?? []), ...fresh] }
      }
      const draft = validateDraft(nextDraft)
      const project = await this.writeProject({
        id: projectId,
        ...draft,
        revision: existing.revision + 1,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      })
      return { source, pages, project, ...extractedForm.length === 0 ? {} : { form: extractedForm } }
    })
  }

  /** Create a project from one PDF upload. Removes the project when the upload is invalid. */
  async createFromPdf(name: string, bytes: Uint8Array, originalName?: string): Promise<{ project: Project; source: SourceInfo }> {
    const project = await this.createProject(name, { blankPage: false })
    try {
      const imported = await this.importSource(project.id, bytes, originalName ?? name, true)
      if (imported.project === undefined) throw new PdfStudioError('INTERNAL', 'Import did not return a project.')
      return { project: imported.project, source: imported.source }
    } catch (error) {
      await this.deleteProject(project.id).catch(() => undefined)
      throw error
    }
  }

  private async requirePages(project: Project): Promise<void> {
    if (project.pages.length === 0) {
      throw new PdfStudioError('NO_PAGES', 'Add a PDF, an image, or a blank page before exporting.')
    }
  }

  private formValuesForSource(project: Project, sourceId: string): Map<string, string> {
    const values = new Map<string, string>()
    for (const field of project.form ?? []) {
      if (field.sourceId === sourceId && field.value !== null) values.set(field.name, field.value)
    }
    return values
  }

  /** Render one project page as displayed, with form values applied to PDF sources. */
  private async renderSourcePage(project: Project, projectId: string, page: PageInfo, dpi: number): Promise<RasterizedPage> {
    if (page.sourceId === null) {
      const display = pageDisplaySize(page)
      return rasterizeBlankPage(display.width, display.height, dpi)
    }
    const source = project.sources.find(candidate => candidate.id === page.sourceId)
    if (source === undefined) throw new PdfStudioError('SOURCE_NOT_FOUND', `Source "${page.sourceId}" was not found.`)
    if (source.kind === 'image') {
      const bytes = await this.readSourceBytes(projectId, source.id)
      return rasterizeImagePage(bytes, page.width, page.height, dpi, { rotation: page.rotation })
    }
    let bytes = await this.readSourceBytes(projectId, source.id)
    const values = this.formValuesForSource(project, source.id)
    if (values.size > 0) bytes = await fillAndFlattenSource(bytes, values)
    return rasterizePdfPage(bytes, page.sourcePageIndex, dpi, { rotation: page.rotation })
  }

  /**
   * Run local OCR over the chosen pages (every page when none are named).
   * Each page is written separately after checking that it did not change while its OCR ran.
   */
  async runOcr(projectId: string, options: { pageIds?: readonly string[]; language: string }): Promise<{ project: Project; pages: Array<{ pageId: string; words: number }> }> {
    ensureProjectId(projectId)
    const language = parseOcrLanguage(options.language)
    const initial = await this.readStoredProject(projectId)
    if (initial.pages.length === 0) throw new PdfStudioError('NO_PAGES', 'Add a page before running OCR.')
    const chosen = options.pageIds === undefined || options.pageIds.length === 0
      ? initial.pages.map(page => page.id)
      : [...options.pageIds]
    const known = new Set(initial.pages.map(page => page.id))
    for (const pageId of chosen) {
      if (!known.has(pageId)) throw new PdfStudioError('BAD_REQUEST', `Page "${pageId}" was not found.`)
    }
    const cachePath = join(this.root, '.ocr-cache')
    const results: Array<{ pageId: string; words: number }> = []
    for (const pageId of chosen) {
      const snapshot = await this.readStoredProject(projectId)
      const page = snapshot.pages.find(candidate => candidate.id === pageId)
      if (page === undefined || page.sourceId === null) {
        results.push({ pageId, words: 0 })
        continue
      }
      const raster = await this.renderSourcePage(snapshot, projectId, page, OCR_DPI)
      const words = await recognizePage(raster.png, language, cachePath, raster.scale)
      const fingerprint = `${page.sourceId}|${page.sourcePageIndex}|${page.rotation}|${page.width}|${page.height}`
      const stale = await this.withLock(projectId, async () => {
        const current = await this.readStoredProject(projectId)
        const currentPage = current.pages.find(candidate => candidate.id === pageId)
        if (currentPage === undefined) return true
        const nextFingerprint = `${currentPage.sourceId}|${currentPage.sourcePageIndex}|${currentPage.rotation}|${currentPage.width}|${currentPage.height}`
        if (nextFingerprint !== fingerprint) return true
        const entry: OcrPage = { pageId, language, words, createdAt: nowIso() }
        const draft = validateDraft(setOcrPage(draftOf(current), entry))
        await this.writeProject({ id: projectId, ...draft, revision: current.revision + 1, createdAt: current.createdAt, updatedAt: nowIso() })
        return false
      })
      results.push({ pageId, words: stale ? 0 : words.length })
    }
    return { project: await this.readStoredProject(projectId), pages: results }
  }

  /** Remove the OCR text layer of the named pages, or of the whole project when none are named. */
  async clearOcr(projectId: string, pageIds: readonly string[] = []): Promise<Project> {
    ensureProjectId(projectId)
    if (pageIds.length > 0) {
      const project = await this.readStoredProject(projectId)
      for (const pageId of pageIds) {
        if (!project.pages.some(page => page.id === pageId)) throw new PdfStudioError('BAD_REQUEST', `Page "${pageId}" was not found.`)
      }
    }
    return this.mutateProject(projectId, draft => removeOcrEntries(draft, pageIds))
  }

  /**
   * Irreversibly burn redaction marks into the pages that carry them: rasterize the page, paint the
   * boxes solid, and replace the page source with the returned image. The original content is no
   * longer part of this page, so it cannot be extracted from the export.
   */
  async applyRedactions(projectId: string, pageIds: readonly string[] = []): Promise<{ project: Project; pages: string[] }> {
    ensureProjectId(projectId)
    return this.withLock(projectId, async () => {
      const existing = await this.readStoredProject(projectId)
      for (const pageId of pageIds) {
        if (!existing.pages.some(page => page.id === pageId)) throw new PdfStudioError('BAD_REQUEST', `Page "${pageId}" was not found.`)
      }
      const marked = new Set(existing.annotations.filter(annotation => annotation.type === 'redact').map(annotation => annotation.pageId))
      const targets = pageIds.length === 0 ? [...marked] : pageIds.filter(pageId => marked.has(pageId))
      if (targets.length === 0) return { project: existing, pages: [] }
      let draft = draftOf(existing)
      const applied: string[] = []
      for (const pageId of targets) {
        const page = existing.pages.find(candidate => candidate.id === pageId)
        if (page === undefined) continue
        const marks = existing.annotations.filter((annotation): annotation is RedactAnnotation => annotation.pageId === pageId && annotation.type === 'redact')
        if (marks.length === 0) continue
        const raster = await this.renderSourcePage(existing, projectId, page, REDACTION_DPI)
        const painted = await paintRasterBoxes(raster.png, raster.width, raster.height, raster.scale, marks.map(mark => ({
          x: mark.x,
          y: mark.y,
          width: mark.width,
          height: mark.height,
          color: mark.fillColor,
        })))
        const source: SourceInfo = {
          id: newId('src'),
          name: `redacted-${pageId.slice(-6)}.png`,
          kind: 'image',
          size: painted.byteLength,
          width: raster.width,
          height: raster.height,
        }
        await this.atomicWrite(this.sourceFile(projectId, source.id, 'image'), painted)
        draft = flattenPageToImage(draft, pageId, source)
        applied.push(pageId)
      }
      const validated = validateDraft(draft)
      const project = await this.writeProject({
        id: projectId,
        ...validated,
        revision: existing.revision + 1,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      })
      return { project, pages: applied }
    })
  }

  /** Re-read the AcroForm definitions of every PDF source, keeping values already entered by name. */
  async refreshFormFields(projectId: string): Promise<Project> {
    ensureProjectId(projectId)
    return this.withLock(projectId, async () => {
      const existing = await this.readStoredProject(projectId)
      const fields: FormField[] = []
      for (const source of existing.sources) {
        if (source.kind !== 'pdf') continue
        const bytes = await this.readSourceBytes(projectId, source.id)
        fields.push(...await extractFormFields(bytes, source.id, existing.pages))
      }
      const seen = new Set<string>()
      const unique = fields.filter(field => {
        if (seen.has(field.name)) return false
        seen.add(field.name)
        return true
      })
      const draft = validateDraft(replaceFormFields(draftOf(existing), unique))
      return this.writeProject({
        id: projectId,
        ...draft,
        revision: existing.revision + 1,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
      })
    })
  }

  /**
   * Build the preview PDF. The editor requests the annotation-free base and draws live annotations
   * itself for instant feedback; other callers may request the annotated preview.
   */
  async buildPreview(projectId: string, options: { annotations?: boolean } = {}): Promise<Uint8Array> {
    const project = await this.readStoredProject(projectId)
    await this.requirePages(project)
    return buildProjectPdf(project, { readSource: sourceId => this.readSourceBytes(projectId, sourceId) }, options)
  }

  /** Build the final PDF for download or an agent export. */
  async buildExport(projectId: string, options: { expectedRevision?: number } = {}): Promise<ExportResult> {
    const project = await this.readStoredProject(projectId)
    if (options.expectedRevision !== undefined && project.revision !== options.expectedRevision) {
      throw new PdfStudioError('CONFLICT', 'This project changed elsewhere. Reload the latest version before exporting.')
    }
    await this.requirePages(project)
    const bytes = await buildProjectPdf(project, { readSource: sourceId => this.readSourceBytes(projectId, sourceId) })
    return { bytes, filename: exportFileName(project.name) }
  }

  /** Summary shape shared by the list tool and HTTP responses. */
  static summary(project: Project): ProjectSummary {
    return summarize(project)
  }
}

export function sanitizeProjectName(name: string): string {
  return cleanUploadName(name, 'pdf').replace(/\.pdf$/i, '') || 'Untitled PDF'
}

export function addUploadedSource(draft: ProjectDraft, imported: ImportedSource): ProjectDraft {
  if (imported.source.kind === 'pdf') return addSourcePages(draft, imported.source, imported.pages)
  return { ...draft, sources: [...draft.sources, imported.source] }
}
