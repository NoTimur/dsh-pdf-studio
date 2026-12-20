import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { PdfStudioService } from '../src/host/service'
import { PDFDocument } from 'pdf-lib'
import { extractPdfText, loadPdf, makeSamplePdf, PNG_1X1, withTempDir } from './helpers'
import { isPdfStudioError } from '../src/shared/errors'
import {
  addAnnotation,
  addSourcePages,
  estimateTextBoxHeight,
  rotatePage,
  setMetadata,
} from '../src/shared/model'
import type { ImageAnnotation, TextAnnotation } from '../src/shared/types'

async function expectError(code: string, operation: () => Promise<unknown>): Promise<void> {
  await assert.rejects(operation, (error: unknown) => {
    assert.equal(isPdfStudioError(error), true, `expected PdfStudioError, got ${String(error)}`)
    assert.equal(isPdfStudioError(error) && error.code, code)
    return true
  })
}

test('a project imports, edits, previews, and exports annotations and page operations', async () => {
  await withTempDir('pdf-studio-service', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const sample = await makeSamplePdf()
    const created = await service.createFromPdf('Quarterly report', sample, 'report.pdf')
    assert.equal(created.project.pages.length, 2)
    assert.equal(created.project.sources[0]!.pageCount, 2)
    assert.equal(created.project.pages[1]!.rotation, 90)

    const stamp = await service.importSource(created.project.id, PNG_1X1, 'stamp.png', false)
    assert.equal(stamp.source.kind, 'image')
    assert.equal(stamp.source.width, 1)
    // The live editor previews a just-uploaded image before its draft is saved.
    const liveStamp = await service.readSource(created.project.id, stamp.source.id)
    assert.equal(liveStamp.source.kind, 'image')
    assert.equal(liveStamp.contentType, 'image/png')
    assert.deepEqual(Buffer.from(liveStamp.bytes), PNG_1X1)

    const text: Omit<TextAnnotation, 'height'> = {
      id: 'an_text',
      pageId: created.project.pages[0]!.id,
      type: 'text',
      x: 42,
      y: 36,
      width: 240,
      text: 'Hello PDF Studio Привет',
      fontSize: 20,
      color: '#111827',
      bold: true,
    }
    const image: ImageAnnotation = {
      id: 'an_image',
      pageId: created.project.pages[1]!.id,
      type: 'image',
      sourceId: stamp.source.id,
      x: 20,
      y: 20,
      width: 50,
      height: 50,
    }

    const updated = await service.mutateProject(created.project.id, (draft) => {
      let next = rotatePage(draft, draft.pages[0]!.id, 90)
      next = setMetadata(next, { title: 'Board packet', author: 'PDF Studio tests', keywords: 'pdf, studio' })
      next = { ...next, sources: [...next.sources, stamp.source] }
      next = addAnnotation(next, { ...text, height: estimateTextBoxHeight(text) })
      next = addAnnotation(next, {
        id: 'an_highlight',
        pageId: next.pages[0]!.id,
        type: 'highlight',
        x: 30,
        y: 110,
        width: 120,
        height: 22,
        color: '#ffe066',
      })
      next = addAnnotation(next, {
        id: 'an_rect',
        pageId: next.pages[1]!.id,
        type: 'rect',
        x: 10,
        y: 10,
        width: 80,
        height: 40,
        strokeColor: '#e5484d',
        fillColor: '#111827',
        strokeWidth: 2,
      })
      next = addAnnotation(next, {
        id: 'an_ink',
        pageId: next.pages[1]!.id,
        type: 'ink',
        x: 100,
        y: 100,
        width: 20,
        height: 10,
        points: [[100, 100], [110, 105], [120, 110]],
        color: '#2563eb',
        strokeWidth: 2,
      })
      next = addAnnotation(next, image)
      return next
    })
    assert.equal(updated.revision, created.project.revision + 1)
    assert.equal(updated.annotations.length, 5)
    assert.equal(updated.pages[0]!.rotation, 90)
    assert.equal(updated.name, 'Quarterly report')

    const preview = await service.buildPreview(updated.id, { annotations: false })
    const previewText = await extractPdfText(preview)
    assert.match(previewText, /Base page one/)
    assert.match(previewText, /Base page two/)
    assert.equal(previewText.includes('Hello PDF Studio'), false, 'base preview must not include annotation text')

    const exported = await service.buildExport(updated.id)
    assert.equal(exported.filename, 'Quarterly report.pdf')
    const exportedText = await extractPdfText(exported.bytes)
    assert.match(exportedText, /Base page one/)
    assert.match(exportedText, /Hello PDF Studio/)
    assert.match(exportedText, /Привет/)

    const document = await loadPdf(exported.bytes)
    assert.equal(document.getPageCount(), 2)
    assert.deepEqual(document.getPages().map(page => page.getRotation().angle), [90, 90])
    assert.deepEqual(document.getPages().map(page => page.getSize()), [{ width: 400, height: 600 }, { width: 600, height: 400 }])
    assert.equal(document.getTitle(), 'Board packet')
    assert.equal(document.getAuthor(), 'PDF Studio tests')
    assert.equal(document.getKeywords(), 'pdf studio')
    assert.match(document.getCreator() ?? '', /PDF Studio/)

    assert.equal((await service.getProject(updated.id)).sources.length, 2)
  })
})

test('optimistic revisions reject stale saves and invalid sources are rejected', async () => {
  await withTempDir('pdf-studio-conflicts', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const project = await service.createProject('Notes', { blankPage: true })
    const draft = {
      name: 'Notes renamed',
      sources: project.sources,
      pages: project.pages,
      annotations: project.annotations,
      meta: project.meta,
    }
    const saved = await service.saveProject(project.id, draft, project.revision)
    assert.equal(saved.revision, project.revision + 1)
    assert.equal(saved.name, 'Notes renamed')
    await expectError('CONFLICT', () => service.saveProject(project.id, draft, project.revision))

    const withMissingSource = { ...draft, sources: [{ id: 'src_missing', name: 'missing.png', kind: 'image', size: 10, width: 1, height: 1 }] }
    await expectError('INVALID_PROJECT', () => service.saveProject(project.id, withMissingSource, saved.revision))

    await expectError('UNSUPPORTED_MEDIA', () => service.importSource(project.id, new Uint8Array([1, 2, 3]), 'notes.txt', false))
    await expectError('INVALID_PDF', () => service.importSource(project.id, new TextEncoder().encode('%PDF-1.7 broken'), 'broken.pdf', false))
    await expectError('BAD_REQUEST', () => service.importSource(project.id, new Uint8Array(), 'empty.pdf', false))
    await expectError('UNSUPPORTED_MEDIA', () => service.importSource(project.id, new TextEncoder().encode('not pdf'), 'x.pdf', true))

    const blank = await service.createProject('Empty', { blankPage: false })
    await expectError('NO_PAGES', () => service.buildPreview(blank.id))
    await expectError('NO_PAGES', () => service.buildExport(blank.id))

    await service.deleteProject(project.id)
    await expectError('PROJECT_NOT_FOUND', () => service.getProject(project.id))
    await expectError('PROJECT_NOT_FOUND', () => service.deleteProject(project.id))
  })
})

test('importing each PDF page keeps source rotations and appends mapped pages', async () => {
  await withTempDir('pdf-studio-import', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const source = await makeSamplePdf({
      pages: [
        { width: 300, height: 500, text: 'One', rotation: 0 },
        { width: 300, height: 500, text: 'Two', rotation: 180 },
      ],
    })
    const project = await service.createProject('Merge target', { blankPage: false })
    const imported = await service.importSource(project.id, source, 'source.pdf', true)
    assert.equal(imported.project?.pages.length, 2)
    assert.deepEqual(imported.project?.pages.map(page => page.rotation), [0, 180])
    assert.equal(imported.pages.length, 2)

    const second = await makeSamplePdf({ pages: [{ width: 200, height: 250, text: 'Three' }] })
    const importedSecond = await service.importSource(project.id, second, 'more.pdf', false)
    const merged = await service.mutateProject(project.id, draft => addSourcePages(draft, importedSecond.source, importedSecond.pages))
    assert.equal(merged.pages.length, 3)
    assert.equal(merged.pages[2]!.width, 200)
    const exported = await service.buildExport(project.id)
    const document = await loadPdf(exported.bytes)
    assert.equal(document.getPageCount(), 3)
    assert.equal((await extractPdfText(exported.bytes)).includes('Three'), true)
  })
})
