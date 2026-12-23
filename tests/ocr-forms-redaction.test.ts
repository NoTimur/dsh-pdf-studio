import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { GlobalFonts, createCanvas, loadImage } from '@napi-rs/canvas'
import { fileURLToPath } from 'node:url'
import { PdfStudioService } from '../src/host/service'
import { rasterizePdfPage } from '../src/host/render'
import { shutdownOcrWorkers } from '../src/host/ocr'
import { collectExistingTextRuns } from '../src/client/existing-text'
import { addAnnotation, newId, setFormFieldValue } from '../src/shared/model'
import { extractPdfText, loadPdf, makeSamplePdf, withTempDir } from './helpers'

after(async () => {
  await shutdownOcrWorkers()
})

async function makeFormPdf(): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  const page = document.addPage([500, 700])
  const font = await document.embedFont(StandardFonts.Helvetica)
  page.drawText('FORM PAGE', { x: 40, y: 650, size: 20, font, color: rgb(0.1, 0.1, 0.1) })
  const form = document.getForm()
  const name = form.createTextField('full_name')
  name.addToPage(page, { x: 40, y: 600, width: 300, height: 24 })
  const agree = form.createCheckBox('agree')
  agree.addToPage(page, { x: 40, y: 560, width: 16, height: 16 })
  const color = form.createRadioGroup('color')
  color.addOptionToPage('red', page, { x: 40, y: 520, width: 16, height: 16 })
  color.addOptionToPage('blue', page, { x: 100, y: 520, width: 16, height: 16 })
  const country = form.createDropdown('country')
  country.addOptions(['RU', 'US'])
  country.addToPage(page, { x: 40, y: 480, width: 140, height: 24 })
  return document.save()
}

/** A one-page image-only PDF with large text, so OCR is exercised on a scanned page. */
let scanFontRegistered = false
async function makeScannedPdf(): Promise<Uint8Array> {
  if (!scanFontRegistered) {
    GlobalFonts.registerFromPath(fileURLToPath(new URL('../assets/fonts/NotoSans-Bold.ttf', import.meta.url)), 'PDFStudioScan')
    scanFontRegistered = true
  }
  const canvas = createCanvas(1200, 500)
  const context = canvas.getContext('2d')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, 1200, 500)
  context.fillStyle = '#000000'
  context.font = 'bold 86px "PDFStudioScan"'
  context.fillText('SCANNED OCR SAMPLE', 70, 180)
  context.font = 'bold 68px "PDFStudioScan"'
  context.fillText('SECOND LINE', 70, 350)
  const png = await canvas.encode('png')
  const scan = await PDFDocument.create()
  const page = scan.addPage([600, 250])
  const image = await scan.embedPng(png)
  page.drawImage(image, { x: 0, y: 0, width: 600, height: 250 })
  return scan.save()
}

async function pdfAnnotations(bytes: Uint8Array): Promise<Array<{ subtype?: string; contentsObj?: { str?: string } }>> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false })
  const document = await task.promise
  try {
    const page = await document.getPage(1)
    return await page.getAnnotations() as unknown as Array<{ subtype?: string; contentsObj?: { str?: string } }>
  } finally {
    await document.destroy()
  }
}

async function samplePixel(png: Uint8Array, x: number, y: number): Promise<[number, number, number]> {
  const image = await loadImage(png)
  const canvas = createCanvas(image.width, image.height)
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0)
  const data = context.getImageData(Math.round(x), Math.round(y), 1, 1).data
  return [data[0]!, data[1]!, data[2]!]
}

test('AcroForm fields are discovered, filled, flattened, and exported', async () => {
  await withTempDir('pdf-studio-forms', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const { project } = await service.createFromPdf('Form project', await makeFormPdf(), 'form.pdf')
    assert.equal(project.form?.length, 4)
    const fullName = project.form!.find(field => field.name === 'full_name')
    assert.ok(fullName)
    assert.equal(fullName.type, 'text')
    assert.equal(fullName.pageId, project.pages[0]!.id)
    assert.ok(fullName.rect !== null && fullName.rect.width > 200)
    assert.deepEqual(project.form!.find(field => field.name === 'color')?.options, ['red', 'blue'])
    assert.deepEqual(project.form!.find(field => field.name === 'country')?.options, ['RU', 'US'])

    const filled = await service.mutateProject(project.id, draft => {
      let next = setFormFieldValue(draft, 'full_name', 'Иван Петров')
      next = setFormFieldValue(next, 'agree', 'true')
      next = setFormFieldValue(next, 'color', 'blue')
      next = setFormFieldValue(next, 'country', 'RU')
      return next
    })
    assert.equal(filled.form?.find(field => field.name === 'full_name')?.value, 'Иван Петров')

    const previewText = await extractPdfText(await service.buildPreview(project.id, { annotations: false }))
    assert.match(previewText, /Иван Петров/)

    const exported = await service.buildExport(project.id)
    const exportText = await extractPdfText(exported.bytes)
    assert.match(exportText, /Иван Петров/)
    const loaded = await loadPdf(exported.bytes)
    assert.equal(loaded.getForm().getFields().length, 0, 'exported form values should be flattened')
  })
})

test('a detached form upload returns fields for the browser draft', async () => {
  await withTempDir('pdf-studio-form-upload', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const project = await service.createProject('Upload forms', { blankPage: true })
    const imported = await service.importSource(project.id, await makeFormPdf(), 'form.pdf', false)
    assert.equal(imported.form?.length, 4)
    assert.equal(imported.form?.find(field => field.name === 'full_name')?.type, 'text')
    assert.equal(imported.project, undefined)
  })
})

test('applying redactions removes page text and replaces the page with an image', async () => {
  await withTempDir('pdf-studio-redaction', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const source = await makeSamplePdf({ pages: [{ width: 400, height: 600, text: 'SECRET 123 PUBLIC' }] })
    const { project } = await service.createFromPdf('Redaction project', source, 'redact.pdf')
    const page = project.pages[0]!
    const marked = await service.mutateProject(project.id, draft => addAnnotation(draft, {
      id: newId('an'),
      pageId: page.id,
      type: 'redact',
      x: 20,
      y: 30,
      width: 360,
      height: 50,
      fillColor: '#000000',
    }))
    assert.equal(marked.annotations.filter(annotation => annotation.type === 'redact').length, 1)
    assert.match(await extractPdfText((await service.buildExport(project.id)).bytes), /SECRET 123 PUBLIC/)

    const applied = await service.applyRedactions(project.id)
    assert.deepEqual(applied.pages, [page.id])
    const flattened = applied.project.pages[0]!
    assert.notEqual(flattened.sourceId, page.sourceId)
    assert.equal(applied.project.sources.find(item => item.id === flattened.sourceId)?.kind, 'image')
    assert.equal(applied.project.annotations.some(annotation => annotation.type === 'redact'), false)

    const exported = await service.buildExport(project.id)
    const text = await extractPdfText(exported.bytes)
    assert.doesNotMatch(text, /SECRET|123|PUBLIC/)
    assert.equal((await loadPdf(exported.bytes)).getPageCount(), 1)
    const raster = await rasterizePdfPage(exported.bytes, 0, 72)
    const [red, green, blue] = await samplePixel(raster.png, 200, 50)
    assert.ok(red < 40 && green < 40 && blue < 40, `redacted area should be black, got ${red},${green},${blue}`)
  })
})

test('OCR recognizes a scanned page and exports an invisible searchable text layer', async () => {
  await withTempDir('pdf-studio-ocr', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const { project } = await service.createFromPdf('Scanned project', await makeScannedPdf(), 'scanned.pdf')
    const page = project.pages[0]!
    assert.equal(project.ocr, undefined)
    const result = await service.runOcr(project.id, { language: 'eng', pageIds: [page.id] })
    assert.ok((result.pages[0]?.words ?? 0) > 0)
    assert.equal(result.pages[0]?.pageId, page.id)
    const entry = result.project.ocr?.find(candidate => candidate.pageId === page.id)
    assert.ok(entry)
    assert.equal(entry.language, 'eng')
    assert.ok(entry.words.every(word => word.confidence >= 0 && word.confidence <= 100))
    const compact = (value: string): string => value.replace(/\s+/g, '').toUpperCase()
    const recognized = compact(entry.words.map(word => word.text).join(' '))
    assert.match(recognized, /SCANNED/)
    assert.match(recognized, /OCR/)
    assert.match(recognized, /SAMPLE/)

    const previewBytes = await service.buildPreview(project.id, { annotations: false })
    const previewText = compact(await extractPdfText(previewBytes))
    assert.match(previewText, /SCANNED/)
    const previewTask = getDocument({ data: new Uint8Array(previewBytes), useSystemFonts: true, isEvalSupported: false })
    const previewDocument = await previewTask.promise
    const previewPage = await previewDocument.getPage(1)
    const runs = collectExistingTextRuns(await previewPage.getTextContent(), previewPage.getViewport({ scale: 1 }))
    assert.ok(
      runs.some(run => compact(run.text).includes('SCANNEDOCRSAMPLE')),
      'OCR text should be exposed as line-level editable runs',
    )
    await previewDocument.destroy()
    const exportText = compact(await extractPdfText((await service.buildExport(project.id)).bytes))
    assert.match(exportText, /SCANNED/)
    assert.match(exportText, /OCR/)
    assert.match(exportText, /SAMPLE/)

    const cleared = await service.clearOcr(project.id, [page.id])
    assert.equal(cleared.ocr?.length ?? 0, 0)
    assert.doesNotMatch(compact(await extractPdfText((await service.buildExport(project.id)).bytes)), /SCANNED/)
  })
})

test('strikeout, underline, notes, and redaction marks export correctly', async () => {
  await withTempDir('pdf-studio-rules', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const project = await service.createProject('Rules and notes', { blankPage: true })
    const page = project.pages[0]!
    await service.mutateProject(project.id, draft => {
      let next = addAnnotation(draft, {
        id: newId('an'), pageId: page.id, type: 'strike', x: 40, y: 100, width: 200, height: 16,
        color: '#e5484d', strokeWidth: 8, opacity: 1,
      })
      next = addAnnotation(next, {
        id: newId('an'), pageId: page.id, type: 'underline', x: 40, y: 140, width: 200, height: 16,
        color: '#2563eb', strokeWidth: 8, opacity: 1,
      })
      next = addAnnotation(next, {
        id: newId('an'), pageId: page.id, type: 'note', x: 80, y: 80, width: 26, height: 26,
        text: 'Check this paragraph', color: '#ffe066', opacity: 1,
      })
      return addAnnotation(next, {
        id: newId('an'), pageId: page.id, type: 'redact', x: 60, y: 220, width: 160, height: 30,
        fillColor: '#000000', opacity: 1,
      })
    })
    const exported = await service.buildExport(project.id)
    const raster = await rasterizePdfPage(exported.bytes, 0, 72)
    const [r1, g1, b1] = await samplePixel(raster.png, 140, 108)
    assert.ok(r1 > 150 && g1 < 120 && b1 < 120, `strike line should be red, got ${r1},${g1},${b1}`)
    const [r2, g2, b2] = await samplePixel(raster.png, 140, 156)
    assert.ok(b2 > 150 && r2 < 130, `underline should be blue, got ${r2},${g2},${b2}`)
    const [rr, rg, rb] = await samplePixel(raster.png, 140, 235)
    assert.ok(rr < 40 && rg < 40 && rb < 40, `redaction mark should be black, got ${rr},${rg},${rb}`)
    const annotations = await pdfAnnotations(exported.bytes)
    const note = annotations.find(annotation => annotation.subtype?.toLowerCase() === 'text')
    assert.ok(note, 'sticky note should export as a PDF text annotation')
    assert.match(note.contentsObj?.str ?? '', /Check this paragraph/)
  })
})

test('bundled font families and text underline/strikethrough export', async () => {
  await withTempDir('pdf-studio-text-style', async (directory) => {
    const service = new PdfStudioService({ root: `${directory}/library` })
    const project = await service.createProject('Styled text', { blankPage: true })
    const page = project.pages[0]!
    await service.mutateProject(project.id, draft => addAnnotation(draft, {
      id: newId('an'),
      pageId: page.id,
      type: 'text',
      text: 'Styled text',
      x: 40,
      y: 40,
      width: 280,
      height: 70,
      fontSize: 28,
      color: '#000000',
      fontFamily: 'serif',
      underline: true,
      strikethrough: true,
    }))
    const exported = await service.buildExport(project.id)
    const raster = await rasterizePdfPage(exported.bytes, 0, 72)
    const [ur, ug, ub] = await samplePixel(raster.png, 80, 73)
    assert.ok(ur < 140 && ug < 140 && ub < 140, `text underline should be dark, got ${ur},${ug},${ub}`)
    const [sr, sg, sb] = await samplePixel(raster.png, 80, 61)
    assert.ok(sr < 140 && sg < 140 && sb < 140, `text strikethrough should be dark, got ${sr},${sg},${sb}`)
  })
})
