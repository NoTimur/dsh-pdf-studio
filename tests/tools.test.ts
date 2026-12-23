import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PdfStudioService } from '../src/host/service'
import { registerPdfStudioTools } from '../src/host/tools'
import { extractPdfText, loadPdf, makeSamplePdf, PNG_1X1, withTempDir } from './helpers'

type RegisteredTool = {
  name: string
  description: string
  parameters: Record<string, unknown>
  output: { render: (args: unknown, value: unknown) => Array<{ type: string; text?: string }> }
  execute: (args: unknown, exec: unknown) => Promise<Record<string, unknown>>
}

test('agent tools create, inspect, edit, and export a PDF Studio project', async () => {
  await withTempDir('pdf-studio-tools', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const tools = new Map<string, RegisteredTool>()
    const fakeContext = {
      tools: {
        register(definition: RegisteredTool) {
          tools.set(definition.name, definition)
          return () => { tools.delete(definition.name) }
        },
      },
      get() { return undefined },
    }
    registerPdfStudioTools(fakeContext as never, service)
    assert.deepEqual([...tools.keys()].sort(), [
      'pdf_studio_create', 'pdf_studio_edit', 'pdf_studio_export', 'pdf_studio_inspect', 'pdf_studio_list', 'pdf_studio_ocr', 'pdf_studio_redact',
    ])
    const exec = { signal: new AbortController().signal }
    const call = async (name: string, args: unknown): Promise<Record<string, any>> => {
      const tool = tools.get(name)
      assert.ok(tool, `missing tool ${name}`)
      return await tool.execute(args, exec) as Record<string, any>
    }

    const created = await call('pdf_studio_create', { name: 'Tool project' })
    const projectId = String(created.project.id)
    const pageId = String(created.project.pages[0].id)
    assert.equal(created.project.pages.length, 1)
    const rendered = tools.get('pdf_studio_create')!.output.render({}, created)
    assert.match(rendered[0]!.text ?? '', /Tool project/)

    const importPath = join(directory, 'extra.pdf')
    await writeFile(importPath, await makeSamplePdf({ pages: [{ width: 320, height: 480, text: 'Imported page' }] }))
    const imagePath = join(directory, 'stamp.png')
    await writeFile(imagePath, PNG_1X1)
    const edited = await call('pdf_studio_edit', {
      project_id: projectId,
      operations: [
        { kind: 'rename', name: 'Edited by tools' },
        { kind: 'set_metadata', title: 'Tool PDF', author: 'Test agent' },
        { kind: 'rotate_all', degrees: 90 },
        { kind: 'add_text', page_id: pageId, text: 'Tool note', x: 24, y: 24, width: 180, font_size: 18, color: '#2563eb' },
        { kind: 'add_highlight', page_id: pageId, x: 20, y: 80, width: 120, height: 22 },
        { kind: 'add_image', page_id: pageId, file_path: imagePath, x: 20, y: 120, width: 40, height: 40 },
        { kind: 'add_ink', page_id: pageId, points: [{ x: 30, y: 180 }, { x: 50, y: 160 }, { x: 70, y: 190 }], color: '#111827', stroke_width: 2 },
        { kind: 'insert_blank_page', index: 1 },
        { kind: 'move_page', page_id: pageId, to_index: 1 },
        { kind: 'import_pdf', file_path: importPath, index: 1 },
      ],
    })
    assert.equal(edited.appliedOperations, 10)
    assert.equal(edited.project.name, 'Edited by tools')
    assert.equal(edited.project.pageCount, 3)
    assert.equal(edited.project.annotationCount, 4)
    assert.equal(edited.addedAnnotationIds.length, 4)

    const inspected = await call('pdf_studio_inspect', { project_id: projectId })
    assert.equal(inspected.pageCount, 3)
    assert.equal(inspected.annotations.length, 4)
    assert.equal(inspected.pages.find((page: { id: string }) => page.id === pageId).rotation, 90)
    assert.equal(inspected.annotations.some((annotation: { type: string; text?: string }) => annotation.type === 'text' && annotation.text === 'Tool note'), true)

    const [textId, highlightId, imageId, inkId] = edited.addedAnnotationIds as string[]
    const changed = await call('pdf_studio_edit', {
      project_id: projectId,
      operations: [
        { kind: 'update_annotation', annotation_id: textId, text: 'Tool note edited', font_size: 20, color: '#e5484d', background: '#ffffff', x: 30, y: 30, bold: true },
        { kind: 'update_annotation', annotation_id: highlightId, width: 140, opacity: 0.25 },
        { kind: 'update_annotation', annotation_id: imageId, x: 30, y: 130 },
        { kind: 'update_annotation', annotation_id: inkId, x: 35, y: 185, width: 60, height: 40, color: '#2563eb' },
      ],
    })
    assert.equal(changed.appliedOperations, 4)
    assert.deepEqual(changed.updatedAnnotationIds, [textId, highlightId, imageId, inkId])
    const reinspected = await call('pdf_studio_inspect', { project_id: projectId })
    const textAnnotation = reinspected.annotations.find((annotation: { id: string }) => annotation.id === textId)
    assert.equal(textAnnotation.text, 'Tool note edited')
    assert.equal(textAnnotation.fontSize, 20)
    assert.equal(textAnnotation.color, '#e5484d')
    assert.equal(textAnnotation.bold, true)
    assert.equal(textAnnotation.background, '#ffffff')
    assert.deepEqual({ x: textAnnotation.x, y: textAnnotation.y }, { x: 30, y: 30 })
    const highlightAnnotation = reinspected.annotations.find((annotation: { id: string }) => annotation.id === highlightId)
    assert.equal(highlightAnnotation.width, 140)
    assert.equal(highlightAnnotation.opacity, 0.25)
    const inkAnnotation = reinspected.annotations.find((annotation: { id: string }) => annotation.id === inkId)
    assert.deepEqual({ x: inkAnnotation.x, y: inkAnnotation.y, width: inkAnnotation.width, height: inkAnnotation.height }, { x: 35, y: 185, width: 60, height: 40 })
    assert.equal(inkAnnotation.color, '#2563eb')

    const listed = await call('pdf_studio_list', {})
    assert.equal(listed.projects.length, 1)
    assert.equal(listed.projects[0].id, projectId)

    const exportPath = join(directory, 'export', 'result.pdf')
    const exported = await call('pdf_studio_export', { project_id: projectId, output_path: exportPath })
    assert.equal(exported.path, exportPath)
    assert.equal(exported.pages, 3)
    const bytes = new Uint8Array(await readFile(exportPath))
    assert.match(await extractPdfText(bytes), /Tool note edited/)
    const document = await loadPdf(bytes)
    assert.equal(document.getPageCount(), 3)
    assert.equal(document.getTitle(), 'Tool PDF')
    assert.equal(document.getAuthor(), 'Test agent')
  })
})

test('agent tools create from an existing PDF and validate operation arguments', async () => {
  await withTempDir('pdf-studio-tools-pdf', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const tools = new Map<string, RegisteredTool>()
    registerPdfStudioTools({
      tools: { register(definition: RegisteredTool) { tools.set(definition.name, definition); return () => undefined } },
      get() { return undefined },
    } as never, service)
    const exec = { signal: new AbortController().signal }
    const sourcePath = join(directory, 'source.pdf')
    await writeFile(sourcePath, await makeSamplePdf())
    const created = await tools.get('pdf_studio_create')!.execute({ file_path: sourcePath }, exec) as Record<string, any>
    assert.equal(created.project.pageCount, 2)
    assert.equal(created.project.name, 'source')
    assert.equal(created.project.sources[0].name, 'source.pdf')

    await assert.rejects(
      () => tools.get('pdf_studio_edit')!.execute({ project_id: created.project.id, operations: [{ kind: 'rename' }] }, exec),
      /invalid arguments/i,
    )
    await assert.rejects(
      () => tools.get('pdf_studio_edit')!.execute({ project_id: 'prj_missing0000', operations: [{ kind: 'rotate_all', degrees: 90 }] }, exec),
      /not found|missing|Project/i,
    )
  })
})
