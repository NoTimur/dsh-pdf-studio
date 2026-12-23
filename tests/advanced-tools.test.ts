import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { PdfStudioService } from '../src/host/service'
import { registerPdfStudioTools } from '../src/host/tools'
import { extractPdfText, withTempDir } from './helpers'

type RegisteredTool = {
  execute: (args: unknown, exec: unknown) => Promise<Record<string, any>>
}

async function makeFormPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  const page = document.addPage([400, 600])
  const font = await document.embedFont(StandardFonts.Helvetica)
  page.drawText('FORM TOOL PAGE', { x: 40, y: 550, size: 18, font, color: rgb(0.1, 0.1, 0.1) })
  const form = document.getForm()
  const name = form.createTextField('full_name')
  name.addToPage(page, { x: 40, y: 500, width: 260, height: 24 })
  const agree = form.createCheckBox('agree')
  agree.addToPage(page, { x: 40, y: 460, width: 16, height: 16 })
  return document.save()
}

function registerTools(service: PdfStudioService, tools: Map<string, RegisteredTool>): void {
  const fakeContext = {
    tools: {
      register(definition: RegisteredTool & { name: string }) {
        tools.set(definition.name, definition)
        return () => { tools.delete(definition.name) }
      },
    },
    get() { return undefined },
  }
  registerPdfStudioTools(fakeContext as never, service)
}

test('agent tools fill forms and export the flattened result', async () => {
  await withTempDir('pdf-studio-advanced-form', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const tools = new Map<string, RegisteredTool>()
    registerTools(service, tools)
    const exec = { signal: new AbortController().signal }
    const call = async (name: string, args: unknown): Promise<Record<string, any>> => {
      const tool = tools.get(name)
      assert.ok(tool, `missing tool ${name}`)
      return await tool.execute(args, exec)
    }
    const inputPath = join(directory, 'form.pdf')
    await writeFile(inputPath, await makeFormPdf())
    const created = await call('pdf_studio_create', { name: 'Form tool project', file_path: inputPath })
    const projectId = String(created.project.id)
    assert.equal(created.project.formFields.length, 2)
    assert.equal(created.project.formFields.find((field: { name: string }) => field.name === 'full_name').type, 'text')

    const edited = await call('pdf_studio_edit', {
      project_id: projectId,
      operations: [
        { kind: 'set_form_field', name: 'full_name', value: 'Ada Lovelace' },
        { kind: 'set_form_field', name: 'agree', value: 'true' },
      ],
    })
    assert.equal(edited.project.formFields.find((field: { name: string }) => field.name === 'full_name').value, 'Ada Lovelace')
    const outputPath = join(directory, 'form-filled.pdf')
    await call('pdf_studio_export', { project_id: projectId, output_path: outputPath })
    assert.match(await extractPdfText(new Uint8Array(await readFile(outputPath))), /Ada Lovelace/)
  })
})

test('agent tools add rules and notes, then apply redactions irreversibly', async () => {
  await withTempDir('pdf-studio-advanced-redact', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const tools = new Map<string, RegisteredTool>()
    registerTools(service, tools)
    const exec = { signal: new AbortController().signal }
    const call = async (name: string, args: unknown): Promise<Record<string, any>> => {
      const tool = tools.get(name)
      assert.ok(tool, `missing tool ${name}`)
      return await tool.execute(args, exec)
    }
    const created = await call('pdf_studio_create', { name: 'Advanced tool project' })
    const projectId = String(created.project.id)
    const pageId = String(created.project.pages[0].id)
    const edited = await call('pdf_studio_edit', {
      project_id: projectId,
      operations: [
        { kind: 'add_strike', page_id: pageId, x: 30, y: 80, width: 160, height: 16 },
        { kind: 'add_underline', page_id: pageId, x: 30, y: 110, width: 160, height: 16 },
        { kind: 'add_note', page_id: pageId, x: 50, y: 50, text: 'Tool note' },
        { kind: 'add_redact', page_id: pageId, x: 40, y: 170, width: 160, height: 30 },
      ],
    })
    assert.equal(edited.appliedOperations, 4)
    assert.equal(edited.addedAnnotationIds.length, 4)
    const inspected = await call('pdf_studio_inspect', { project_id: projectId })
    assert.deepEqual(
      inspected.annotations.map((annotation: { type: string }) => annotation.type).sort(),
      ['note', 'redact', 'strike', 'underline'],
    )
    const redacted = await call('pdf_studio_redact', { project_id: projectId, page_ids: [pageId] })
    assert.deepEqual(redacted.pages, [pageId])
    assert.equal(redacted.applied, 1)
    assert.equal(redacted.project.annotations.some((annotation: { type: string }) => annotation.type === 'redact'), false)
    assert.equal(redacted.project.annotations.some((annotation: { type: string }) => annotation.type === 'note'), true)
    const outputPath = join(directory, 'redacted.pdf')
    const exported = await call('pdf_studio_export', { project_id: projectId, output_path: outputPath })
    assert.equal(exported.pages, 1)
    assert.equal(exported.annotations, 3)
  })
})
