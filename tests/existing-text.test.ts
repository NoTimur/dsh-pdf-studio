import test from 'node:test'
import assert from 'node:assert/strict'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { collectExistingTextRuns, detectTextColors } from '../src/client/existing-text'
import { makeSamplePdf } from './helpers'

test('horizontal PDF.js text runs map onto displayed page coordinates', async () => {
  const bytes = await makeSamplePdf({ pages: [{ width: 400, height: 500, text: 'Base text' }] })
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false })
  const document = await task.promise
  const page = await document.getPage(1)
  const viewport = page.getViewport({ scale: 1 })
  const content = await page.getTextContent()
  const runs = collectExistingTextRuns(content, viewport)
  const run = runs.find(candidate => candidate.text.includes('Base text'))
  assert.ok(run, 'the drawn text line should be editable')
  assert.equal(run.text, 'Base text')
  assert.ok(Math.abs(run.x - 30) < 0.1)
  assert.ok(Math.abs(run.baseline - 60) < 0.1)
  assert.ok(Math.abs(run.fontSize - 18) < 0.1)
  assert.ok(run.width > 20)
  await document.destroy()
})

test('sampled page pixels yield background and contrasting text colours', () => {
  const width = 6
  const height = 4
  const pixels = new Uint8ClampedArray(width * height * 4)
  for (let index = 0; index < pixels.length; index += 4) {
    pixels[index] = 10
    pixels[index + 1] = 20
    pixels[index + 2] = 80
    pixels[index + 3] = 255
  }
  // Two white glyph pixels and one transparent pixel must not become the background.
  pixels[0] = 255
  pixels[1] = 255
  pixels[2] = 255
  pixels[4] = 255
  pixels[5] = 255
  pixels[6] = 255
  pixels[3] = 255
  pixels[7] = 255
  pixels[12] = 0
  pixels[13] = 0
  pixels[14] = 0
  pixels[15] = 0
  const colors = detectTextColors(pixels, width, height)
  assert.ok(colors)
  assert.equal(colors.background, '#0a1450')
  assert.equal(colors.text, '#ffffff')

  const flat = new Uint8ClampedArray(width * height * 4)
  for (let index = 0; index < flat.length; index += 4) {
    flat[index] = 10
    flat[index + 1] = 20
    flat[index + 2] = 80
    flat[index + 3] = 255
  }
  const fallback = detectTextColors(flat, width, height)
  assert.ok(fallback)
  assert.equal(fallback.background, '#0a1450')
  assert.equal(fallback.text, '#ffffff')
})
