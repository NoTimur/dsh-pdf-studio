import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { pageAnnotationTransform } from '../src/host/pdf'
import { PdfStudioService } from '../src/host/service'
import { addAnnotation, rotatePage } from '../src/shared/model'
import type { PageInfo } from '../src/shared/types'
import { loadPdf, makeSamplePdf, withTempDir } from './helpers'

function page(rotation: PageInfo['rotation']): PageInfo {
  return { id: 'pg_crop', sourceId: 'src_pdf', sourcePageIndex: 0, rotation, width: 500, height: 700, cropX: 50, cropY: 40 }
}

test('annotation transforms account for CropBox origin and rotation', () => {
  assert.deepEqual(pageAnnotationTransform(page(0)), [1, 0, 0, 1, 50, 40])
  assert.deepEqual(pageAnnotationTransform(page(90)), [0, 1, -1, 0, 550, 40])
  assert.deepEqual(pageAnnotationTransform(page(180)), [-1, 0, 0, -1, 550, 740])
  assert.deepEqual(pageAnnotationTransform(page(270)), [0, -1, 1, 0, 50, 740])
})

test('importing and exporting a PDF with an offset CropBox keeps visible page geometry', async () => {
  await withTempDir('pdf-studio-cropbox', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const source = await makeSamplePdf({
      pages: [{
        width: 600,
        height: 800,
        text: 'Visible area',
        cropBox: { x: 50, y: 40, width: 500, height: 700 },
      }],
    })
    const created = await service.createFromPdf('Crop test', source, 'crop.pdf')
    const importedPage = created.project.pages[0]!
    assert.deepEqual(
      { width: importedPage.width, height: importedPage.height, cropX: importedPage.cropX, cropY: importedPage.cropY, rotation: importedPage.rotation },
      { width: 500, height: 700, cropX: 50, cropY: 40, rotation: 0 },
    )

    const updated = await service.mutateProject(created.project.id, (draft) => {
      let next = addAnnotation(draft, {
        id: 'an_crop',
        pageId: importedPage.id,
        type: 'rect',
        x: 10,
        y: 10,
        width: 100,
        height: 24,
        strokeColor: '#e5484d',
        fillColor: '#111827',
        strokeWidth: 2,
      })
      next = rotatePage(next, importedPage.id, 90)
      return next
    })
    const rotatedPage = updated.pages[0]!
    assert.equal(rotatedPage.rotation, 90)
    assert.deepEqual(
      { width: rotatedPage.width, height: rotatedPage.height, cropX: rotatedPage.cropX, cropY: rotatedPage.cropY },
      { width: 500, height: 700, cropX: 50, cropY: 40 },
    )
    const annotation = updated.annotations.find(candidate => candidate.id === 'an_crop')!
    assert.deepEqual(
      { x: annotation.x, y: annotation.y, width: annotation.width, height: annotation.height },
      { x: 666, y: 10, width: 24, height: 100 },
    )

    const exported = await service.buildExport(updated.id)
    const document = await loadPdf(exported.bytes)
    const exportedPage = document.getPage(0)
    const crop = exportedPage.getCropBox()
    assert.deepEqual({ x: crop.x, y: crop.y, width: crop.width, height: crop.height }, { x: 50, y: 40, width: 500, height: 700 })
    assert.equal(exportedPage.getRotation().angle, 90)
  })
})
