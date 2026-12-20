import test from 'node:test'
import assert from 'node:assert/strict'
import { PdfStudioError, isPdfStudioError } from '../src/shared/errors'
import {
  addAnnotation,
  addSourcePages,
  deletePages,
  duplicatePage,
  insertBlankPage,
  movePage,
  pageDisplaySize,
  pagesForSource,
  removeAnnotations,
  resizeAnnotation,
  rotateAnnotation,
  rotatePage,
  validateDraft,
} from '../src/shared/model'
import type { Annotation, ProjectDraft, SourceInfo } from '../src/shared/types'

const PDF_SOURCE: SourceInfo = { id: 'src_pdf', name: 'sample.pdf', kind: 'pdf', size: 100, pageCount: 2 }
const IMAGE_SOURCE: SourceInfo = { id: 'src_img', name: 'stamp.png', kind: 'image', size: 50, width: 10, height: 10 }

function draft(): ProjectDraft {
  return {
    name: 'Test PDF',
    sources: [PDF_SOURCE, IMAGE_SOURCE],
    pages: [
      { id: 'pg_first', sourceId: 'src_pdf', sourcePageIndex: 0, rotation: 0, width: 400, height: 600 },
      { id: 'pg_blank', sourceId: null, sourcePageIndex: 0, rotation: 0, width: 300, height: 500 },
    ],
    annotations: [
      { id: 'an_text', pageId: 'pg_first', type: 'text', x: 10, y: 20, width: 120, height: 40, text: 'Hello', fontSize: 16, color: '#111827' },
      { id: 'an_highlight', pageId: 'pg_first', type: 'highlight', x: 30, y: 80, width: 90, height: 16, color: '#ffe066', opacity: 0.4 },
      { id: 'an_ink', pageId: 'pg_blank', type: 'ink', x: 5, y: 6, width: 20, height: 10, points: [[5, 6], [25, 16]], color: '#111827', strokeWidth: 2 },
    ],
    meta: { title: 'Title' },
  }
}

test('rotation swaps display dimensions and transforms annotations four times back', () => {
  const original = draft()
  assert.deepEqual(pageDisplaySize(original.pages[0]!), { width: 400, height: 600 })
  let rotated = rotatePage(original, 'pg_first', 90)
  assert.equal(rotated.pages[0]!.rotation, 90)
  assert.deepEqual(pageDisplaySize(rotated.pages[0]!), { width: 600, height: 400 })
  const text = rotated.annotations.find(annotation => annotation.id === 'an_text')!
  assert.deepEqual({ x: text.x, y: text.y, width: text.width, height: text.height }, { x: 540, y: 10, width: 40, height: 120 })
  const highlight = rotated.annotations.find(annotation => annotation.id === 'an_highlight')!
  assert.deepEqual({ x: highlight.x, y: highlight.y, width: highlight.width, height: highlight.height }, { x: 504, y: 30, width: 16, height: 90 })
  rotated = rotatePage(rotatePage(rotatePage(rotated, 'pg_first', 90), 'pg_first', 90), 'pg_first', 90)
  assert.equal(rotated.pages[0]!.rotation, 0)
  const back = rotated.annotations.find(annotation => annotation.id === 'an_text')!
  assert.deepEqual({ x: back.x, y: back.y, width: back.width, height: back.height }, { x: 10, y: 20, width: 120, height: 40 })
})

test('ink rotation and resizing keep point geometry in sync', () => {
  const annotation = draft().annotations.find(candidate => candidate.id === 'an_ink')!
  const rotated = rotateAnnotation(annotation, 90, 300, 500)
  assert.equal(rotated.type, 'ink')
  assert.deepEqual({ x: rotated.x, y: rotated.y, width: rotated.width, height: rotated.height }, { x: 484, y: 5, width: 10, height: 20 })
  assert.deepEqual(rotated.points, [[494, 5], [484, 25]])
  const resized = resizeAnnotation(rotated, { x: 0, y: 0, width: 20, height: 40 })
  assert.deepEqual(resized.points, [[20, 0], [0, 40]])
})

test('page operations add, move, duplicate, and delete pages consistently', () => {
  let next = insertBlankPage(draft(), { index: 1, width: 200, height: 300 })
  assert.equal(next.pages.length, 3)
  assert.equal(next.pages[1]!.width, 200)
  next = movePage(next, 'pg_first', 2)
  assert.notEqual(next.pages[0]!.id, 'pg_first')
  assert.equal(next.pages[1]!.id, 'pg_blank')
  assert.equal(next.pages[2]!.id, 'pg_first')

  const duplicated = duplicatePage(next, 'pg_first')
  assert.equal(duplicated.pages.length, 4)
  const copy = duplicated.pages[3]!
  assert.notEqual(copy.id, 'pg_first')
  assert.equal(copy.sourceId, 'src_pdf')
  const copiedAnnotations = duplicated.annotations.filter(annotation => annotation.pageId === copy.id)
  assert.equal(copiedAnnotations.length, 2)
  assert.ok(copiedAnnotations.every(annotation => annotation.id !== 'an_text' && annotation.id !== 'an_highlight'))

  next = deletePages(duplicated, [copy.id])
  assert.equal(next.pages.length, 3)
  assert.equal(next.annotations.some(annotation => annotation.pageId === copy.id), false)
})

test('annotations can be added, removed, and updated with validation', () => {
  let next = addAnnotation(draft(), {
    id: 'an_rect',
    pageId: 'pg_blank',
    type: 'rect',
    x: 10,
    y: 10,
    width: 60,
    height: 30,
    strokeColor: '#e5484d',
    strokeWidth: 2,
  } satisfies Annotation)
  assert.equal(next.annotations.length, 4)
  next = removeAnnotations(next, ['an_highlight'])
  assert.equal(next.annotations.some(annotation => annotation.id === 'an_highlight'), false)
  assert.throws(() => removeAnnotations(next, ['missing']), (error: unknown) => isPdfStudioError(error) && error.code === 'BAD_REQUEST')
  assert.throws(() => addAnnotation(next, {
    id: 'an_image',
    pageId: 'pg_first',
    type: 'image',
    sourceId: 'src_pdf',
    x: 0,
    y: 0,
    width: 10,
    height: 10,
  }), (error: unknown) => isPdfStudioError(error) && error.code === 'INVALID_PROJECT')
})

test('text replacements keep their cover colour and source text item', () => {
  const replacement: Annotation = {
    id: 'an_replace',
    pageId: 'pg_first',
    type: 'text',
    x: 40,
    y: 40,
    width: 200,
    height: 28,
    text: 'Replacement',
    fontSize: 18,
    color: '#ffffff',
    background: '#0f172a',
    sourceItemIndex: 4,
  }
  const validated = validateDraft({ ...draft(), annotations: [replacement] })
  const saved = validated.annotations[0]!
  assert.equal(saved.type, 'text')
  assert.equal(saved.background, '#0f172a')
  assert.equal(saved.sourceItemIndex, 4)
  assert.throws(() => validateDraft({ ...draft(), annotations: [{ ...replacement, background: 'navy' }] }))
  assert.throws(() => validateDraft({ ...draft(), annotations: [{ ...replacement, sourceItemIndex: -1 }] }))
  assert.throws(() => validateDraft({ ...draft(), annotations: [{ ...replacement, sourceItemIndex: 1.5 }] }))
})

test('sources and pages are validated against each other', () => {
  const source: SourceInfo = { id: 'src_extra', name: 'extra.pdf', kind: 'pdf', size: 100, pageCount: 1 }
  const pages = pagesForSource(source, [{ width: 200, height: 200, rotation: 90 }])
  assert.equal(pages.length, 1)
  assert.equal(pages[0]!.rotation, 90)
  const next = addSourcePages(draft(), source, pages)
  assert.equal(next.sources.length, 3)
  assert.equal(next.pages.length, 3)

  assert.throws(() => validateDraft({ ...draft(), pages: [{ id: 'pg_bad', sourceId: 'missing', sourcePageIndex: 0, rotation: 0, width: 100, height: 100 }] }))
  assert.throws(() => validateDraft({ ...draft(), pages: [
    { id: 'pg_same', sourceId: 'src_pdf', sourcePageIndex: 0, rotation: 0, width: 100, height: 100 },
    { id: 'pg_same', sourceId: 'src_pdf', sourcePageIndex: 1, rotation: 0, width: 100, height: 100 },
  ] }))
  assert.throws(() => validateDraft({ ...draft(), annotations: [{ id: 'an_bad', pageId: 'pg_first', type: 'text', x: 0, y: 0, width: 20, height: 20, text: 'x', fontSize: 12, color: 'red' }] }))
  assert.throws(() => validateDraft({ ...draft(), pages: [{ id: 'pg_x', sourceId: 'src_pdf', sourcePageIndex: 5, rotation: 0, width: 100, height: 100 }] }))
})

test('PdfStudioError carries stable codes and HTTP status', () => {
  const error = new PdfStudioError('CONFLICT', 'changed')
  assert.equal(error.code, 'CONFLICT')
  assert.equal(error.status, 409)
  assert.equal(isPdfStudioError(error), true)
})
