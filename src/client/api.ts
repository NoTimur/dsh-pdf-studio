/** Same-origin API client for the PDF Studio Host routes. The DSH browser session authenticates every call. */
import { draftOf } from '../shared/model'
import type { FormField, PageInfo, Project, ProjectDraft, ProjectSummary, SourceInfo } from '../shared/types'

export const API_BASE = '/pdf-studio-api'
export const ASSET_BASE = '/pdf-studio-assets'

export class PdfStudioApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(message: string, status: number, code = 'INTERNAL') {
    super(message)
    this.name = 'PdfStudioApiError'
    this.status = status
    this.code = code
  }
}

export interface ProjectEnvelope {
  project: Project
  summary: ProjectSummary
}

export interface SourceUploadResult {
  source: SourceInfo
  pages: PageInfo[]
  form?: FormField[]
  project?: Project
  summary?: ProjectSummary
}

export interface OcrRunResult extends ProjectEnvelope {
  pages: Array<{ pageId: string; words: number }>
}

export interface RedactionResult extends ProjectEnvelope {
  pages: string[]
  applied: number
}

async function failure(response: Response): Promise<PdfStudioApiError> {
  let message = `Request failed (${response.status})`
  let code = 'INTERNAL'
  try {
    const body = await response.json() as { error?: { message?: string; code?: string } }
    if (typeof body.error?.message === 'string') message = body.error.message
    if (typeof body.error?.code === 'string') code = body.error.code
  } catch {
    // The response was not JSON; keep the status-based message.
  }
  return new PdfStudioApiError(message, response.status, code)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    ...init,
    headers: {
      ...init?.body !== undefined && !(init.body instanceof Blob) ? { 'content-type': 'application/json' } : {},
      ...init?.headers,
    },
  })
  if (!response.ok) throw await failure(response)
  return await response.json() as T
}

export async function listProjects(signal?: AbortSignal): Promise<ProjectSummary[]> {
  const data = await request<{ projects: ProjectSummary[] }>('/projects', { signal })
  return data.projects
}

export async function getProject(projectId: string, signal?: AbortSignal): Promise<ProjectEnvelope> {
  return request<ProjectEnvelope>(`/projects/${encodeURIComponent(projectId)}`, { signal })
}

export async function createProject(name: string, blankPage: boolean): Promise<ProjectEnvelope> {
  return request<ProjectEnvelope>('/projects', {
    method: 'POST',
    body: JSON.stringify({ name, blankPage }),
  })
}

export async function saveProject(projectId: string, revision: number, draft: ProjectDraft): Promise<ProjectEnvelope> {
  return request<ProjectEnvelope>(`/projects/${encodeURIComponent(projectId)}`, {
    method: 'PUT',
    body: JSON.stringify({ revision, ...draft }),
  })
}

export async function deleteProject(projectId: string): Promise<void> {
  await request<{ ok: true }>(`/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' })
}

export async function runOcr(projectId: string, options: { language: string; pageIds?: string[] }): Promise<OcrRunResult> {
  return request<OcrRunResult>(`/projects/${encodeURIComponent(projectId)}/ocr`, {
    method: 'POST',
    body: JSON.stringify(options),
  })
}

export async function clearOcr(projectId: string, pageIds?: string[]): Promise<ProjectEnvelope> {
  return request<ProjectEnvelope>(`/projects/${encodeURIComponent(projectId)}/ocr/clear`, {
    method: 'POST',
    body: JSON.stringify(pageIds === undefined ? {} : { pageIds }),
  })
}

export async function applyRedactions(projectId: string, pageIds?: string[]): Promise<RedactionResult> {
  return request<RedactionResult>(`/projects/${encodeURIComponent(projectId)}/redactions/apply`, {
    method: 'POST',
    body: JSON.stringify(pageIds === undefined ? {} : { pageIds }),
  })
}

export async function refreshFormFields(projectId: string): Promise<ProjectEnvelope> {
  return request<ProjectEnvelope>(`/projects/${encodeURIComponent(projectId)}/form/refresh`, {
    method: 'POST',
  })
}

export async function uploadSource(projectId: string, file: File, attach: boolean): Promise<SourceUploadResult> {
  const query = new URLSearchParams({ name: file.name, attach: attach ? '1' : '0' })
  return request<SourceUploadResult>(`/projects/${encodeURIComponent(projectId)}/sources?${query.toString()}`, {
    method: 'POST',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  })
}

/** Load the annotation-free base pages. Live annotations are drawn by the editor overlay for instant feedback. */
export async function fetchBasePreview(projectId: string, revision: number, signal?: AbortSignal): Promise<Uint8Array> {
  const response = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/preview.pdf?annotations=0&v=${revision}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  })
  if (!response.ok) throw await failure(response)
  return new Uint8Array(await response.arrayBuffer())
}

export async function fetchExport(projectId: string, expectedRevision?: number, signal?: AbortSignal): Promise<{ blob: Blob; filename: string }> {
  const query = new URLSearchParams({ t: String(Date.now()) })
  if (expectedRevision !== undefined) query.set('revision', String(expectedRevision))
  const response = await fetch(`${API_BASE}/projects/${encodeURIComponent(projectId)}/export.pdf?${query.toString()}`, {
    credentials: 'same-origin',
    cache: 'no-store',
    signal,
  })
  if (!response.ok) throw await failure(response)
  const disposition = response.headers.get('content-disposition') ?? ''
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1]
  const plain = /filename="([^"]+)"/i.exec(disposition)?.[1]
  let filename = 'document.pdf'
  if (encoded !== undefined) {
    try { filename = decodeURIComponent(encoded) } catch { filename = plain ?? filename }
  } else if (plain !== undefined) {
    filename = plain
  }
  return { blob: await response.blob(), filename }
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => { URL.revokeObjectURL(url) }, 30_000)
}

export function sourceUrl(projectId: string, sourceId: string): string {
  return `${API_BASE}/projects/${encodeURIComponent(projectId)}/sources/${encodeURIComponent(sourceId)}`
}

export function draftForSave(project: Project): ProjectDraft {
  return draftOf(project)
}
