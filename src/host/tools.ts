/** Model-facing PDF Studio tools. They operate on the same service and pure operations as the editor. */
import { existsSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { PdfStudioError, errorMessage } from '../shared/errors'
import {
  A4_HEIGHT,
  A4_WIDTH,
  FONT_FAMILIES,
  MAX_PDF_BYTES,
  type Annotation,
  type FontFamily,
  type ImageAnnotation,
  type NoteAnnotation,
  type Project,
  type RedactAnnotation,
  type StrikeAnnotation,
  type TextAnnotation,
  type UnderlineAnnotation,
} from '../shared/types'
import {
  addAnnotation,
  addSourcePages,
  appendFormFields,
  deletePages,
  duplicatePages,
  estimateTextBoxHeight,
  insertBlankPage,
  movePage,
  newId,
  pageDisplaySize,
  removeAnnotations,
  removeOcr,
  resizeAnnotation,
  rotateAllPages,
  rotatePage,
  setFormFieldValue,
  setMetadata,
  translateAnnotation,
  updateAnnotation,
  validateDraft,
} from '../shared/model'
import { ImportedSource, PdfStudioService } from './service'

interface FsTargetLike {
  readonly targetKey?: string
}

interface FsLike {
  readonly sandboxMode?: string
  resolve(path: string, options?: { cwd?: string; signal?: AbortSignal }): Promise<FsTargetLike>
  readBytes(target: FsTargetLike, signal: AbortSignal | undefined, maxBytes: number): Promise<Uint8Array>
  writeBytes(target: FsTargetLike, data: Uint8Array, expected?: unknown, signal?: AbortSignal, policy?: unknown): Promise<unknown>
  processPath?(target: FsTargetLike): string
}

interface WorkingDirectoryLike {
  ensure(agent: unknown, signal: AbortSignal): Promise<string>
}

interface SandboxPolicyLike {
  resolve(request: { session?: unknown }): unknown
}

interface AgentLike {
  readonly session?: unknown
}

function agentSession(exec: ToolExecution): unknown {
  return (exec.agent as AgentLike | undefined)?.session
}

async function workspaceDirectory(ctx: Context, exec: ToolExecution): Promise<string> {
  const workingDirectory = ctx.get('workingDirectory') as WorkingDirectoryLike | undefined
  if (workingDirectory !== undefined && exec.agent !== undefined) {
    return workingDirectory.ensure(exec.agent, exec.signal)
  }
  return process.cwd()
}

interface ResolvedFile {
  absolutePath: string
  fs?: FsLike
  target?: FsTargetLike
  cwd: string
}

async function resolveWorkspaceFile(ctx: Context, exec: ToolExecution, filePath: string): Promise<ResolvedFile> {
  if (typeof filePath !== 'string' || filePath.trim() === '') {
    throw new PdfStudioError('BAD_REQUEST', 'A non-empty file path is required.')
  }
  const cwd = await workspaceDirectory(ctx, exec)
  const fs = ctx.get('fs') as FsLike | undefined
  if (fs !== undefined && typeof fs.readBytes === 'function') {
    const target = await fs.resolve(filePath, { cwd, signal: exec.signal })
    const absolutePath = fs.processPath?.(target) ?? (isAbsolute(filePath) ? filePath : resolve(cwd, filePath))
    return { absolutePath, fs, target, cwd }
  }
  return { absolutePath: isAbsolute(filePath) ? filePath : resolve(cwd, filePath), cwd }
}

async function readWorkspaceBytes(ctx: Context, exec: ToolExecution, filePath: string, maxBytes = MAX_PDF_BYTES): Promise<{ bytes: Uint8Array; absolutePath: string }> {
  const resolved = await resolveWorkspaceFile(ctx, exec, filePath)
  try {
    if (resolved.fs !== undefined && resolved.target !== undefined) {
      const bytes = await resolved.fs.readBytes(resolved.target, exec.signal, maxBytes)
      return { bytes: new Uint8Array(bytes), absolutePath: resolved.absolutePath }
    }
    const info = await stat(resolved.absolutePath)
    if (!info.isFile()) throw new PdfStudioError('BAD_REQUEST', `"${filePath}" is not a regular file.`)
    if (info.size > maxBytes) throw new PdfStudioError('TOO_LARGE', `"${filePath}" is larger than 128 MB.`)
    return { bytes: new Uint8Array(await readFile(resolved.absolutePath)), absolutePath: resolved.absolutePath }
  } catch (error) {
    if (error instanceof PdfStudioError) throw error
    throw new PdfStudioError('BAD_REQUEST', `Could not read "${filePath}": ${errorMessage(error)}`)
  }
}

async function writeWorkspaceBytes(ctx: Context, exec: ToolExecution, filePath: string, bytes: Uint8Array): Promise<string> {
  const resolved = await resolveWorkspaceFile(ctx, exec, filePath)
  try {
    if (resolved.fs !== undefined && resolved.target !== undefined) {
      const policyService = ctx.get('sandboxPolicy') as SandboxPolicyLike | undefined
      const policy = policyService?.resolve(exec.agent === undefined ? {} : { session: agentSession(exec) })
      await resolved.fs.writeBytes(resolved.target, bytes, undefined, exec.signal, policy)
      return resolved.absolutePath
    }
    await mkdir(dirname(resolved.absolutePath), { recursive: true })
    await writeFile(resolved.absolutePath, bytes)
    return resolved.absolutePath
  } catch (error) {
    throw new PdfStudioError('EXPORT_FAILED', `Could not write "${filePath}": ${errorMessage(error)}`)
  }
}

function uniquePath(directory: string, preferred: string): string {
  if (!existsSync(join(directory, preferred))) return join(directory, preferred)
  const dot = preferred.lastIndexOf('.')
  const stem = dot > 0 ? preferred.slice(0, dot) : preferred
  const extension = dot > 0 ? preferred.slice(dot) : ''
  for (let index = 2; index < 1000; index += 1) {
    const candidate = `${stem}-${index}${extension}`
    if (!existsSync(join(directory, candidate))) return join(directory, candidate)
  }
  return join(directory, `${stem}-${Date.now()}${extension}`)
}

function jsonText(value: unknown): string {
  return JSON.stringify(value, null, 2)
}

function asJson(value: unknown): any {
  return JSON.parse(JSON.stringify(value))
}

function pageSummaries(project: Project) {
  const counts = new Map<string, number>()
  for (const annotation of project.annotations) counts.set(annotation.pageId, (counts.get(annotation.pageId) ?? 0) + 1)
  return project.pages.map((page, index) => {
    const display = pageDisplaySize(page)
    return {
      index,
      id: page.id,
      sourceId: page.sourceId,
      sourcePageIndex: page.sourceId === null ? null : page.sourcePageIndex,
      rotation: page.rotation,
      width: page.width,
      height: page.height,
      displayWidth: display.width,
      displayHeight: display.height,
      annotationCount: counts.get(page.id) ?? 0,
    }
  })
}

function annotationSummary(annotation: Annotation) {
  if (annotation.type === 'ink') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      pointCount: annotation.points.length,
      color: annotation.color,
      strokeWidth: annotation.strokeWidth,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'image') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      sourceId: annotation.sourceId,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'text') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      text: annotation.text,
      fontSize: annotation.fontSize,
      color: annotation.color,
      bold: annotation.bold === true,
      italic: annotation.italic === true,
      fontFamily: annotation.fontFamily ?? 'sans',
      underline: annotation.underline === true,
      strikethrough: annotation.strikethrough === true,
      align: annotation.align ?? 'left',
      background: annotation.background ?? null,
      sourceItemIndex: annotation.sourceItemIndex ?? null,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'rect') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      strokeColor: annotation.strokeColor,
      fillColor: annotation.fillColor ?? null,
      strokeWidth: annotation.strokeWidth,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'strike' || annotation.type === 'underline') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      color: annotation.color,
      strokeWidth: annotation.strokeWidth,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'note') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      text: annotation.text,
      color: annotation.color,
      opacity: annotation.opacity,
    }
  }
  if (annotation.type === 'redact') {
    return {
      id: annotation.id,
      pageId: annotation.pageId,
      type: annotation.type,
      x: annotation.x,
      y: annotation.y,
      width: annotation.width,
      height: annotation.height,
      fillColor: annotation.fillColor,
      opacity: annotation.opacity,
    }
  }
  return {
    id: annotation.id,
    pageId: annotation.pageId,
    type: annotation.type,
    x: annotation.x,
    y: annotation.y,
    width: annotation.width,
    height: annotation.height,
    color: annotation.color,
    opacity: annotation.opacity,
  }
}

function projectDetail(project: Project, includeAnnotations = false) {
  return {
    id: project.id,
    name: project.name,
    revision: project.revision,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
    meta: project.meta,
    sources: project.sources,
    pageCount: project.pages.length,
    annotationCount: project.annotations.length,
    pages: pageSummaries(project),
    ocrPages: (project.ocr ?? []).map(entry => ({
      pageId: entry.pageId,
      language: entry.language,
      wordCount: entry.words.length,
      createdAt: entry.createdAt,
    })),
    formFields: (project.form ?? []).map(field => ({
      name: field.name,
      type: field.type,
      pageId: field.pageId,
      rect: field.rect,
      options: field.options,
      value: field.value,
      readOnly: field.readOnly,
      required: field.required,
      ...field.multiline === true ? { multiline: true } : {},
      ...field.maxLength === undefined ? {} : { maxLength: field.maxLength },
    })),
    ...includeAnnotations
      ? { annotations: project.annotations.slice(0, 400).map(annotationSummary), annotationsTruncated: project.annotations.length > 400 }
      : {},
  }
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') throw new PdfStudioError('BAD_REQUEST', `${label} must be a non-empty string.`)
  return value
}

type EditOperation =
  | { kind: 'rename'; name: string }
  | { kind: 'set_metadata'; title?: string; author?: string; subject?: string; keywords?: string }
  | { kind: 'rotate_page'; page_id: string; degrees: number }
  | { kind: 'rotate_all'; degrees: number }
  | { kind: 'delete_pages'; page_ids: string[] }
  | { kind: 'duplicate_pages'; page_ids: string[] }
  | { kind: 'move_page'; page_id: string; to_index: number }
  | { kind: 'insert_blank_page'; index?: number; width?: number; height?: number }
  | { kind: 'remove_annotations'; annotation_ids: string[] }
  | { kind: 'import_pdf'; file_path: string; index?: number }
  | { kind: 'add_image'; page_id: string; file_path: string; x: number; y: number; width?: number; height?: number; opacity?: number }
  | { kind: 'add_text'; page_id: string; text: string; x: number; y: number; width: number; font_size?: number; color?: string; bold?: boolean; italic?: boolean; font_family?: FontFamily; underline?: boolean; strikethrough?: boolean; align?: 'left' | 'center' | 'right'; opacity?: number; background?: string }
  | { kind: 'add_highlight'; page_id: string; x: number; y: number; width: number; height: number; color?: string; opacity?: number }
  | { kind: 'add_rect'; page_id: string; x: number; y: number; width: number; height: number; stroke_color?: string; fill_color?: string | null; stroke_width?: number; opacity?: number }
  | { kind: 'add_ink'; page_id: string; points: Array<{ x: number; y: number }>; color?: string; stroke_width?: number; opacity?: number }
  | {
    kind: 'update_annotation'
    annotation_id: string
    x?: number
    y?: number
    width?: number
    height?: number
    text?: string
    font_size?: number
    color?: string
    bold?: boolean
    italic?: boolean
    font_family?: FontFamily
    underline?: boolean
    strikethrough?: boolean
    align?: 'left' | 'center' | 'right'
    opacity?: number
    stroke_color?: string
    fill_color?: string | null
    stroke_width?: number
    background?: string | null
  }
  | { kind: 'add_strike'; page_id: string; x: number; y: number; width: number; height: number; color?: string; stroke_width?: number; opacity?: number }
  | { kind: 'add_underline'; page_id: string; x: number; y: number; width: number; height: number; color?: string; stroke_width?: number; opacity?: number }
  | { kind: 'add_note'; page_id: string; x: number; y: number; width?: number; height?: number; text: string; color?: string; opacity?: number }
  | { kind: 'add_redact'; page_id: string; x: number; y: number; width: number; height: number; color?: string; opacity?: number }
  | { kind: 'set_form_field'; name: string; value: string }
  | { kind: 'remove_ocr'; page_ids?: string[] }

const OPERATION_DESCRIPTION = 'Ordered edits, applied atomically. Page coordinates are PDF points in the displayed page (origin top-left, y down); rotations are clockwise; to_index is the final zero-based position.'

const OPERATION_SCHEMA = {
  type: 'array' as const,
  required: true as const,
  description: OPERATION_DESCRIPTION,
  items: {
    oneOf: [
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'rename' },
          name: { type: 'string' as const, required: true as const, description: 'New project name.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'set_metadata' },
          title: { type: 'string' as const, description: 'Document title. Empty string clears it.' },
          author: { type: 'string' as const, description: 'Document author. Empty string clears it.' },
          subject: { type: 'string' as const, description: 'Document subject. Empty string clears it.' },
          keywords: { type: 'string' as const, description: 'Comma-separated keywords. Empty string clears them.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'rotate_page' },
          page_id: { type: 'string' as const, required: true as const },
          degrees: { type: 'number' as const, required: true as const, enum: [90, 180, 270], description: 'Clockwise rotation to add.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'rotate_all' },
          degrees: { type: 'number' as const, required: true as const, enum: [90, 180, 270], description: 'Clockwise rotation to add to every page.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'delete_pages' },
          page_ids: { type: 'array' as const, required: true as const, items: { type: 'string' as const }, description: 'Page ids from pdf_studio_inspect.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'duplicate_pages' },
          page_ids: { type: 'array' as const, required: true as const, items: { type: 'string' as const }, description: 'Each page is copied directly after itself, with its annotations.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'move_page' },
          page_id: { type: 'string' as const, required: true as const },
          to_index: { type: 'number' as const, required: true as const, description: 'Final zero-based position.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'insert_blank_page' },
          index: { type: 'number' as const, description: 'Zero-based insertion index; defaults to the end.' },
          width: { type: 'number' as const, description: `Page width in points; A4 is ${A4_WIDTH}.` },
          height: { type: 'number' as const, description: `Page height in points; A4 is ${A4_HEIGHT}.` },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'remove_annotations' },
          annotation_ids: { type: 'array' as const, required: true as const, items: { type: 'string' as const }, description: 'Annotation ids from pdf_studio_inspect.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'import_pdf' },
          file_path: { type: 'string' as const, required: true as const, description: 'PDF path, relative to the Session working directory or absolute.' },
          index: { type: 'number' as const, description: 'Where to insert the imported pages; defaults to the end.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_image' },
          page_id: { type: 'string' as const, required: true as const },
          file_path: { type: 'string' as const, required: true as const, description: 'PNG or JPEG path, relative to the Session working directory or absolute.' },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, description: 'Display width in points; derived from the image aspect ratio when omitted.' },
          height: { type: 'number' as const, description: 'Display height in points; derived from the image aspect ratio when omitted.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_text' },
          page_id: { type: 'string' as const, required: true as const },
          text: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const, description: 'Wrap width in points.' },
          font_size: { type: 'number' as const, description: 'Points; defaults to 16.' },
          color: { type: 'string' as const, description: 'Hex color such as #111827.' },
          bold: { type: 'boolean' as const },
          italic: { type: 'boolean' as const },
          font_family: { type: 'string' as const, enum: [...FONT_FAMILIES], description: 'Font family; defaults to sans (Noto Sans).' },
          underline: { type: 'boolean' as const, description: 'Underline each wrapped line of text.' },
          strikethrough: { type: 'boolean' as const, description: 'Strike through each wrapped line of text.' },
          align: { type: 'string' as const, enum: ['left', 'center', 'right'] },
          opacity: { type: 'number' as const, description: '0 to 1.' },
          background: { type: 'string' as const, description: 'Optional opaque hex background behind the text, useful when covering existing page text.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_highlight' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const },
          height: { type: 'number' as const, required: true as const },
          color: { type: 'string' as const, description: 'Hex color; defaults to #ffe066.' },
          opacity: { type: 'number' as const, description: '0 to 1; defaults to 0.38.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_rect' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const },
          height: { type: 'number' as const, required: true as const },
          stroke_color: { type: 'string' as const, description: 'Hex border color; defaults to #e5484d.' },
          fill_color: { type: 'string' as const, description: 'Optional hex fill for a solid cover; it does not remove text beneath.' },
          stroke_width: { type: 'number' as const, description: 'Defaults to 2; 0 removes the border.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_ink' },
          page_id: { type: 'string' as const, required: true as const },
          points: {
            type: 'array' as const,
            required: true as const,
            description: 'Ordered stroke points in display coordinates. At least two points.',
            items: {
              type: 'object' as const,
              additionalProperties: false,
              properties: {
                x: { type: 'number' as const, required: true as const },
                y: { type: 'number' as const, required: true as const },
              },
            },
          },
          color: { type: 'string' as const, description: 'Hex color; defaults to #111827.' },
          stroke_width: { type: 'number' as const, description: 'Defaults to 2.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'update_annotation' },
          annotation_id: { type: 'string' as const, required: true as const, description: 'Annotation id from pdf_studio_inspect.' },
          x: { type: 'number' as const, description: 'New left edge in displayed page points.' },
          y: { type: 'number' as const, description: 'New top edge in displayed page points.' },
          width: { type: 'number' as const, description: 'New width in points.' },
          height: { type: 'number' as const, description: 'New height in points. For text, omit to recompute from wrapping.' },
          text: { type: 'string' as const, description: 'New text for a text annotation.' },
          font_size: { type: 'number' as const, description: 'New font size for a text annotation.' },
          color: { type: 'string' as const, description: 'New hex color for text, highlight, ink, or stroke.' },
          bold: { type: 'boolean' as const, description: 'Text weight.' },
          italic: { type: 'boolean' as const, description: 'Text style.' },
          font_family: { type: 'string' as const, enum: [...FONT_FAMILIES], description: 'Font family for a text annotation.' },
          underline: { type: 'boolean' as const, description: 'Underline text.' },
          strikethrough: { type: 'boolean' as const, description: 'Strike through text.' },
          align: { type: 'string' as const, enum: ['left', 'center', 'right'] },
          opacity: { type: 'number' as const, description: '0 to 1.' },
          stroke_color: { type: 'string' as const, description: 'New border color for a rectangle.' },
          fill_color: {
            oneOf: [{ type: 'string' as const }, { type: 'null' as const }],
            description: 'New fill for a rectangle; null or an empty string removes it.',
          },
          stroke_width: { type: 'number' as const, description: 'New stroke width for a rectangle or ink annotation.' },
          background: {
            oneOf: [{ type: 'string' as const }, { type: 'null' as const }],
            description: 'New background for a text annotation; null or an empty string removes it.',
          },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_strike' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const },
          height: { type: 'number' as const, required: true as const },
          color: { type: 'string' as const, description: 'Hex color; defaults to #e5484d.' },
          stroke_width: { type: 'number' as const, description: 'Line thickness; defaults to 1.6.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_underline' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const },
          height: { type: 'number' as const, required: true as const },
          color: { type: 'string' as const, description: 'Hex color; defaults to #2563eb.' },
          stroke_width: { type: 'number' as const, description: 'Line thickness; defaults to 1.6.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_note' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, description: 'Icon width in points; defaults to 26.' },
          height: { type: 'number' as const, description: 'Icon height in points; defaults to 26.' },
          text: { type: 'string' as const, required: true as const, description: 'Sticky note contents.' },
          color: { type: 'string' as const, description: 'Hex note color; defaults to #ffe066.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'add_redact' },
          page_id: { type: 'string' as const, required: true as const },
          x: { type: 'number' as const, required: true as const },
          y: { type: 'number' as const, required: true as const },
          width: { type: 'number' as const, required: true as const },
          height: { type: 'number' as const, required: true as const },
          color: { type: 'string' as const, description: 'Opaque redaction color; defaults to #000000.' },
          opacity: { type: 'number' as const, description: '0 to 1.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'set_form_field' },
          name: { type: 'string' as const, required: true as const, description: 'Field name from pdf_studio_inspect.' },
          value: { type: 'string' as const, required: true as const, description: 'New value; empty string clears it. Use "true"/"false" for checkboxes and an option name for radio groups and dropdowns.' },
        },
      },
      {
        type: 'object' as const, additionalProperties: false, properties: {
          kind: { type: 'string' as const, required: true as const, const: 'remove_ocr' },
          page_ids: { type: 'array' as const, items: { type: 'string' as const }, description: 'Pages whose OCR text layer to remove; every page when omitted.' },
        },
      },
    ],
  },
} as const

function numberOr(value: unknown, fallback: number, label: string): number {
  if (value === undefined) return fallback
  if (typeof value !== 'number' || !Number.isFinite(value)) throw new PdfStudioError('BAD_REQUEST', `${label} must be a finite number.`)
  return value
}

function stringOr(value: unknown, fallback: string, label: string): string {
  if (value === undefined) return fallback
  if (typeof value !== 'string') throw new PdfStudioError('BAD_REQUEST', `${label} must be a string.`)
  return value
}

function optionalFontFamily(value: unknown): FontFamily | undefined {
  if (value === undefined) return undefined
  if (typeof value !== 'string' || !(FONT_FAMILIES as readonly string[]).includes(value)) {
    throw new PdfStudioError('BAD_REQUEST', `font_family must be one of ${FONT_FAMILIES.join(', ')}.`)
  }
  return value as FontFamily
}

function requirePageId(value: unknown, label: string): string {
  const pageId = requireString(value, label)
  if (pageId === '') throw new PdfStudioError('BAD_REQUEST', `${label} is required.`)
  return pageId
}

/** Register PDF Studio tools. Kept separate so a composition without `tools` still gets the editor. */
export function registerPdfStudioTools(ctx: Context, service: PdfStudioService): void {
  ctx.tools.register(defineTool({
    name: 'pdf_studio_list',
    description: 'List PDF Studio projects saved in this DSH profile. Returns each project id, name, page and annotation count, revision, and update time.',
    parameters: {},
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute() {
      return asJson({ root: service.root, projects: await service.list() })
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_create',
    description: 'Create a new PDF Studio project. Give file_path to start from an existing PDF, or omit it for a blank one-page A4 document. Returns the project id and page ids; use pdf_studio_edit to change it and pdf_studio_export to write a PDF.',
    parameters: {
      name: { type: 'string', description: 'Project name. Defaults to the PDF file name, or "Untitled PDF".' },
      file_path: { type: 'string', description: 'Existing PDF path, relative to the Session working directory or absolute.' },
      blank_page: { type: 'boolean', description: 'With no file_path, add an A4 page. Defaults to true.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args, exec) {
      const input = args as { name?: string; file_path?: string; blank_page?: boolean }
      try {
        if (input.file_path !== undefined) {
          const { bytes, absolutePath } = await readWorkspaceBytes(ctx, exec, input.file_path)
          const sourceName = cleanSourceName(input.file_path)
          const projectName = input.name?.trim() || sourceName.replace(/\.pdf$/i, '') || 'Untitled PDF'
          const created = await service.createFromPdf(projectName, bytes, sourceName)
          return asJson({ project: projectDetail(created.project), source: created.source, inputPath: absolutePath })
        }
        const project = await service.createProject(input.name?.trim() || 'Untitled PDF', { blankPage: input.blank_page !== false })
        return asJson({ project: projectDetail(project) })
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_inspect',
    description: 'Read one PDF Studio project: metadata, every page (id, index, rotation, dimensions, annotation count), annotations with their ids and properties, OCR text-layer status, and fillable form fields. Read this before editing coordinates or removing items.',
    parameters: {
      project_id: { type: 'string', required: true, description: 'Project id from pdf_studio_list or pdf_studio_create.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args) {
      const input = args as { project_id: string }
      try {
        const project = await service.getProject(requireString(input.project_id, 'project_id'))
        return asJson(projectDetail(project, true))
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_ocr',
    description: 'Run local OCR on scanned pages with Tesseract. Recognized words become editable text, searchable content, and an invisible text layer on export. Language models are bundled; no network is used. Use pdf_studio_inspect to see page ids and existing OCR layers first.',
    parameters: {
      project_id: { type: 'string', required: true, description: 'Project id.' },
      language: { type: 'string', required: true, enum: ['eng', 'rus', 'eng+rus'], description: 'Recognition language: English, Russian, or both joined with +.' },
      page_ids: { type: 'array', items: { type: 'string' }, description: 'Pages to recognize; omit to recognize every page.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args) {
      const input = args as { project_id: string; language: string; page_ids?: string[] }
      try {
        const result = await service.runOcr(requireString(input.project_id, 'project_id'), {
          language: requireString(input.language, 'language'),
          ...input.page_ids === undefined ? {} : { pageIds: input.page_ids },
        })
        return asJson({ project: projectDetail(result.project), pages: result.pages })
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_redact',
    description: 'Apply redaction marks on a project. The marked areas are painted solid, each affected page is flattened to an image, and the original page content is removed from the export, so hidden text can no longer be extracted. This is irreversible for the page content. Add marks first with pdf_studio_edit kind "add_redact".',
    parameters: {
      project_id: { type: 'string', required: true, description: 'Project id.' },
      page_ids: { type: 'array', items: { type: 'string' }, description: 'Pages whose redactions to apply; omit to apply them on every page that has marks.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args) {
      const input = args as { project_id: string; page_ids?: string[] }
      try {
        const result = await service.applyRedactions(requireString(input.project_id, 'project_id'), input.page_ids ?? [])
        return asJson({ project: projectDetail(result.project, true), pages: result.pages, applied: result.pages.length })
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_edit',
    description: 'Edit a PDF Studio project atomically: rename, set metadata, rotate, delete, duplicate, reorder or insert pages, import PDFs, remove or update annotations, add text boxes (five bundled font families, underline, strikethrough), highlights, rectangles, freehand ink, images, strikeout/underline rules, sticky notes (exported as real PDF note annotations), or redaction marks, set form field values, and remove OCR layers. Strikeout, underline, redaction, and annotation text are burned into the PDF on export. Use pdf_studio_inspect first for page ids and dimensions. Rotate pages before placing new annotations if exact alignment matters. Use pdf_studio_redact to apply redaction marks and pdf_studio_ocr to recognize text.',
    parameters: {
      project_id: { type: 'string', required: true, description: 'Project id.' },
      operations: OPERATION_SCHEMA,
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args, exec) {
      const input = args as { project_id: string; operations: EditOperation[] }
      try {
        const projectId = requireString(input.project_id, 'project_id')
        if (!Array.isArray(input.operations) || input.operations.length === 0) {
          throw new PdfStudioError('BAD_REQUEST', 'operations must contain at least one edit.')
        }
        if (input.operations.length > 100) throw new PdfStudioError('BAD_REQUEST', 'At most 100 operations can be applied at once.')
        await service.getProject(projectId)
        const prepared = new Map<number, ImportedSource>()
        const imageSources = new Map<number, ImportedSource>()
        for (const [index, operation] of input.operations.entries()) {
          if (operation.kind === 'import_pdf') {
            if (operation.file_path === undefined) throw new PdfStudioError('BAD_REQUEST', 'import_pdf needs file_path.')
            const { bytes } = await readWorkspaceBytes(ctx, exec, operation.file_path)
            const imported = await service.importSource(projectId, bytes, cleanSourceName(operation.file_path), false)
            if (imported.source.kind !== 'pdf') throw new PdfStudioError('UNSUPPORTED_MEDIA', 'import_pdf only accepts PDF files.')
            prepared.set(index, imported)
          } else if (operation.kind === 'add_image') {
            const { bytes } = await readWorkspaceBytes(ctx, exec, operation.file_path)
            const imported = await service.importSource(projectId, bytes, cleanSourceName(operation.file_path), false)
            if (imported.source.kind !== 'image') throw new PdfStudioError('UNSUPPORTED_MEDIA', 'add_image only accepts PNG or JPEG files.')
            imageSources.set(index, imported)
          }
        }
        const addedAnnotationIds: string[] = []
        const updatedAnnotationIds: string[] = []
        const updated = await service.mutateProject(projectId, draft => {
          let next = draft
          for (const [index, operation] of input.operations.entries()) {
            switch (operation.kind) {
              case 'rename':
                validateDraft({ ...next, name: operation.name })
                next = { ...next, name: operation.name.trim() }
                break
              case 'set_metadata': {
                const meta: Record<string, string> = {}
                for (const key of ['title', 'author', 'subject', 'keywords'] as const) {
                  const value = operation[key]
                  if (value !== undefined) meta[key] = value
                }
                next = setMetadata(next, meta)
                break
              }
              case 'rotate_page':
                next = rotatePage(next, requirePageId(operation.page_id, 'page_id'), numberOr(operation.degrees, 0, 'degrees'))
                break
              case 'rotate_all':
                next = rotateAllPages(next, numberOr(operation.degrees, 0, 'degrees'))
                break
              case 'delete_pages':
                next = deletePages(next, requireStringArray(operation.page_ids, 'page_ids'))
                break
              case 'duplicate_pages':
                next = duplicatePages(next, requireStringArray(operation.page_ids, 'page_ids'))
                break
              case 'move_page':
                next = movePage(next, requirePageId(operation.page_id, 'page_id'), numberOr(operation.to_index, 0, 'to_index'))
                break
              case 'insert_blank_page':
                next = insertBlankPage(next, {
                  ...operation.index === undefined ? {} : { index: operation.index },
                  ...operation.width === undefined ? {} : { width: operation.width },
                  ...operation.height === undefined ? {} : { height: operation.height },
                })
                break
              case 'remove_annotations':
                next = removeAnnotations(next, requireStringArray(operation.annotation_ids, 'annotation_ids'))
                break
              case 'import_pdf': {
                const imported = prepared.get(index)!
                next = addSourcePages(next, imported.source, imported.pages, operation.index)
                if (imported.form !== undefined) next = appendFormFields(next, imported.form)
                break
              }
              case 'add_image': {
                const imported = imageSources.get(index)!
                const pageId = requirePageId(operation.page_id, 'page_id')
                const source = imported.source
                const aspect = (source.width ?? 1) / (source.height ?? 1)
                const width = operation.width === undefined
                  ? operation.height === undefined ? 200 : operation.height * aspect
                  : operation.width
                const height = operation.height === undefined ? width / aspect : operation.height
                const annotation: ImageAnnotation = {
                  id: newId('an'),
                  pageId,
                  type: 'image',
                  sourceId: source.id,
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width,
                  height,
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = { ...next, sources: [...next.sources, source] }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_text': {
                const pageId = requirePageId(operation.page_id, 'page_id')
                const fontSize = numberOr(operation.font_size, 16, 'font_size')
                const width = numberOr(operation.width, 200, 'width')
                const background = operation.background
                const fontFamily = optionalFontFamily(operation.font_family)
                const annotation: TextAnnotation = {
                  id: newId('an'),
                  pageId,
                  type: 'text',
                  text: requireString(operation.text, 'text'),
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width,
                  height: 0,
                  fontSize,
                  color: stringOr(operation.color, '#111827', 'color'),
                  ...operation.bold === true ? { bold: true } : {},
                  ...operation.italic === true ? { italic: true } : {},
                  ...fontFamily === undefined ? {} : { fontFamily },
                  ...operation.underline === true ? { underline: true } : {},
                  ...operation.strikethrough === true ? { strikethrough: true } : {},
                  ...operation.align === 'center' || operation.align === 'right' ? { align: operation.align } : {},
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                  ...background === undefined || background === null || background === '' ? {} : { background },
                }
                annotation.height = estimateTextBoxHeight(annotation)
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_highlight': {
                const annotation: Annotation = {
                  id: newId('an'),
                  pageId: requirePageId(operation.page_id, 'page_id'),
                  type: 'highlight',
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width: numberOr(operation.width, 100, 'width'),
                  height: numberOr(operation.height, 18, 'height'),
                  color: stringOr(operation.color, '#ffe066', 'color'),
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_rect': {
                const annotation: Annotation = {
                  id: newId('an'),
                  pageId: requirePageId(operation.page_id, 'page_id'),
                  type: 'rect',
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width: numberOr(operation.width, 100, 'width'),
                  height: numberOr(operation.height, 40, 'height'),
                  strokeColor: stringOr(operation.stroke_color, '#e5484d', 'stroke_color'),
                  strokeWidth: numberOr(operation.stroke_width, 2, 'stroke_width'),
                  ...operation.fill_color === undefined ? {} : { fillColor: operation.fill_color },
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_ink': {
                if (!Array.isArray(operation.points) || operation.points.length < 2) {
                  throw new PdfStudioError('BAD_REQUEST', 'add_ink needs at least two points.')
                }
                const points = operation.points.map((point, pointIndex) => [
                  numberOr(point.x, 0, `points[${pointIndex}].x`),
                  numberOr(point.y, 0, `points[${pointIndex}].y`),
                ] as [number, number])
                const xs = points.map(point => point[0])
                const ys = points.map(point => point[1])
                const minX = Math.min(...xs)
                const minY = Math.min(...ys)
                const maxX = Math.max(...xs)
                const maxY = Math.max(...ys)
                const annotation: Annotation = {
                  id: newId('an'),
                  pageId: requirePageId(operation.page_id, 'page_id'),
                  type: 'ink',
                  x: minX,
                  y: minY,
                  width: Math.max(0.5, maxX - minX),
                  height: Math.max(0.5, maxY - minY),
                  points,
                  color: stringOr(operation.color, '#111827', 'color'),
                  strokeWidth: numberOr(operation.stroke_width, 2, 'stroke_width'),
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_strike':
              case 'add_underline': {
                const annotation: StrikeAnnotation | UnderlineAnnotation = operation.kind === 'add_strike'
                  ? {
                      id: newId('an'),
                      pageId: requirePageId(operation.page_id, 'page_id'),
                      type: 'strike',
                      x: numberOr(operation.x, 0, 'x'),
                      y: numberOr(operation.y, 0, 'y'),
                      width: numberOr(operation.width, 100, 'width'),
                      height: numberOr(operation.height, 12, 'height'),
                      color: stringOr(operation.color, '#e5484d', 'color'),
                      strokeWidth: numberOr(operation.stroke_width, 1.6, 'stroke_width'),
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  : {
                      id: newId('an'),
                      pageId: requirePageId(operation.page_id, 'page_id'),
                      type: 'underline',
                      x: numberOr(operation.x, 0, 'x'),
                      y: numberOr(operation.y, 0, 'y'),
                      width: numberOr(operation.width, 100, 'width'),
                      height: numberOr(operation.height, 12, 'height'),
                      color: stringOr(operation.color, '#2563eb', 'color'),
                      strokeWidth: numberOr(operation.stroke_width, 1.6, 'stroke_width'),
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_note': {
                const annotation: NoteAnnotation = {
                  id: newId('an'),
                  pageId: requirePageId(operation.page_id, 'page_id'),
                  type: 'note',
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width: numberOr(operation.width, 26, 'width'),
                  height: numberOr(operation.height, 26, 'height'),
                  text: requireString(operation.text, 'text'),
                  color: stringOr(operation.color, '#ffe066', 'color'),
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'add_redact': {
                const annotation: RedactAnnotation = {
                  id: newId('an'),
                  pageId: requirePageId(operation.page_id, 'page_id'),
                  type: 'redact',
                  x: numberOr(operation.x, 0, 'x'),
                  y: numberOr(operation.y, 0, 'y'),
                  width: numberOr(operation.width, 100, 'width'),
                  height: numberOr(operation.height, 24, 'height'),
                  fillColor: stringOr(operation.color, '#000000', 'color'),
                  ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                }
                next = addAnnotation(next, annotation)
                addedAnnotationIds.push(annotation.id)
                break
              }
              case 'set_form_field':
                next = setFormFieldValue(next, requireString(operation.name, 'name'), operation.value === '' ? null : requireString(operation.value, 'value'))
                break
              case 'remove_ocr':
                next = removeOcr(next, operation.page_ids === undefined ? [] : requireStringArray(operation.page_ids, 'page_ids'))
                break
              case 'update_annotation': {
                const annotationId = requireString(operation.annotation_id, 'annotation_id')
                const existing = next.annotations.find(annotation => annotation.id === annotationId)
                if (existing === undefined) {
                  throw new PdfStudioError('BAD_REQUEST', `Annotation "${annotationId}" was not found.`)
                }
                const hasChanges = operation.x !== undefined || operation.y !== undefined
                  || operation.width !== undefined || operation.height !== undefined
                  || operation.text !== undefined || operation.font_size !== undefined
                  || operation.color !== undefined || operation.bold !== undefined || operation.italic !== undefined
                  || operation.font_family !== undefined || operation.underline !== undefined || operation.strikethrough !== undefined
                  || operation.align !== undefined || operation.opacity !== undefined
                  || operation.stroke_color !== undefined || operation.fill_color !== undefined || operation.stroke_width !== undefined
                  || operation.background !== undefined
                if (!hasChanges) throw new PdfStudioError('BAD_REQUEST', 'update_annotation needs at least one field to change.')
                let updated: Annotation
                if (existing.type === 'ink') {
                  let ink = existing
                  if (operation.x !== undefined || operation.y !== undefined) {
                    const nextX = operation.x === undefined ? ink.x : numberOr(operation.x, ink.x, 'x')
                    const nextY = operation.y === undefined ? ink.y : numberOr(operation.y, ink.y, 'y')
                    ink = translateAnnotation(ink, nextX - ink.x, nextY - ink.y)
                  }
                  if (operation.width !== undefined || operation.height !== undefined) {
                    ink = resizeAnnotation(ink, {
                      x: ink.x,
                      y: ink.y,
                      width: operation.width === undefined ? ink.width : numberOr(operation.width, ink.width, 'width'),
                      height: operation.height === undefined ? ink.height : numberOr(operation.height, ink.height, 'height'),
                    })
                  }
                  updated = {
                    ...ink,
                    ...operation.color === undefined ? {} : { color: operation.color },
                    ...operation.stroke_width === undefined ? {} : { strokeWidth: numberOr(operation.stroke_width, ink.strokeWidth, 'stroke_width') },
                    ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                  }
                } else {
                  const base = {
                    ...existing,
                    x: operation.x === undefined ? existing.x : numberOr(operation.x, existing.x, 'x'),
                    y: operation.y === undefined ? existing.y : numberOr(operation.y, existing.y, 'y'),
                    width: operation.width === undefined ? existing.width : numberOr(operation.width, existing.width, 'width'),
                    height: operation.height === undefined ? existing.height : numberOr(operation.height, existing.height, 'height'),
                  }
                  if (base.type === 'text') {
                    const text = operation.text === undefined ? base.text : requireString(operation.text, 'text')
                    const fontSize = operation.font_size === undefined
                      ? base.fontSize
                      : numberOr(operation.font_size, base.fontSize, 'font_size')
                    updated = {
                      ...base,
                      text,
                      fontSize,
                      ...operation.height === undefined
                        ? { height: estimateTextBoxHeight({ text, width: base.width, fontSize }) }
                        : {},
                      ...operation.color === undefined ? {} : { color: operation.color },
                      ...operation.bold === undefined ? {} : { bold: operation.bold },
                      ...operation.italic === undefined ? {} : { italic: operation.italic },
                      ...operation.font_family === undefined ? {} : { fontFamily: optionalFontFamily(operation.font_family) },
                      ...operation.underline === undefined ? {} : { underline: operation.underline === true },
                      ...operation.strikethrough === undefined ? {} : { strikethrough: operation.strikethrough === true },
                      ...operation.align === undefined ? {} : { align: operation.align },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                      ...operation.background === undefined
                        ? {}
                        : { background: operation.background === null || operation.background === '' ? undefined : operation.background },
                    }
                  } else if (base.type === 'highlight') {
                    updated = {
                      ...base,
                      ...operation.color === undefined ? {} : { color: operation.color },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  } else if (base.type === 'rect') {
                    updated = {
                      ...base,
                      ...operation.stroke_color === undefined && operation.color === undefined
                        ? {}
                        : { strokeColor: operation.stroke_color ?? operation.color! },
                      ...operation.stroke_width === undefined
                        ? {}
                        : { strokeWidth: numberOr(operation.stroke_width, base.strokeWidth, 'stroke_width') },
                      ...operation.fill_color === undefined
                        ? {}
                        : { fillColor: operation.fill_color === null || operation.fill_color === '' ? undefined : operation.fill_color },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  } else if (base.type === 'strike' || base.type === 'underline') {
                    updated = {
                      ...base,
                      ...operation.color === undefined ? {} : { color: operation.color },
                      ...operation.stroke_width === undefined
                        ? {}
                        : { strokeWidth: numberOr(operation.stroke_width, base.strokeWidth, 'stroke_width') },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  } else if (base.type === 'note') {
                    updated = {
                      ...base,
                      ...operation.text === undefined ? {} : { text: requireString(operation.text, 'text') },
                      ...operation.color === undefined ? {} : { color: operation.color },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  } else if (base.type === 'redact') {
                    updated = {
                      ...base,
                      ...operation.fill_color === undefined && operation.color === undefined
                        ? {}
                        : { fillColor: (operation.fill_color ?? operation.color)! },
                      ...operation.opacity === undefined ? {} : { opacity: operation.opacity },
                    }
                  } else {
                    updated = { ...base, ...operation.opacity === undefined ? {} : { opacity: operation.opacity } }
                  }
                }
                next = updateAnnotation(next, updated)
                updatedAnnotationIds.push(annotationId)
                break
              }
              default:
                throw new PdfStudioError('BAD_REQUEST', `Unknown edit operation "${(operation as { kind?: string }).kind ?? '?'}".`)
            }
          }
          return validateDraft(next)
        })
        return asJson({
          project: projectDetail(updated),
          appliedOperations: input.operations.length,
          addedAnnotationIds,
          updatedAnnotationIds,
        })
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'pdf_studio_export',
    description: 'Render a PDF Studio project with all page edits and annotations and write it as a PDF file. Defaults to a new file in the Session working directory and avoids overwriting existing files; an explicit output_path may replace a file.',
    parameters: {
      project_id: { type: 'string', required: true, description: 'Project id.' },
      output_path: { type: 'string', description: 'Destination PDF path, relative to the Session working directory or absolute.' },
    },
    output: {
      schema: { type: 'json' },
      render: (_args, value) => [{ type: 'text', text: jsonText(value) }],
    },
    async execute(args, exec) {
      const input = args as { project_id: string; output_path?: string }
      try {
        const projectId = requireString(input.project_id, 'project_id')
        const project = await service.getProject(projectId)
        const result = await service.buildExport(projectId)
        const cwd = await workspaceDirectory(ctx, exec)
        let destination: string
        if (input.output_path !== undefined && input.output_path.trim() !== '') {
          destination = input.output_path
        } else {
          destination = uniquePath(cwd, result.filename)
        }
        const absolutePath = await writeWorkspaceBytes(ctx, exec, destination, result.bytes)
        return asJson({
          path: absolutePath,
          filename: result.filename,
          bytes: result.bytes.byteLength,
          pages: project.pages.length,
          annotations: project.annotations.length,
          projectId,
          revision: project.revision,
        })
      } catch (error) {
        throw normalizeToolError(error)
      }
    },
  }))
}

function requireStringArray(value: unknown, label: string): string[] {
  if (!Array.isArray(value) || value.some(item => typeof item !== 'string' || item.trim() === '')) {
    throw new PdfStudioError('BAD_REQUEST', `${label} must be a non-empty array of ids.`)
  }
  if (value.length === 0) throw new PdfStudioError('BAD_REQUEST', `${label} must not be empty.`)
  return value
}

function cleanSourceName(filePath: string): string {
  return basename(filePath.replaceAll('\\', '/')).slice(0, 200) || 'document.pdf'
}

function normalizeToolError(error: unknown): Error {
  if (error instanceof PdfStudioError) return error
  return new Error(errorMessage(error))
}
