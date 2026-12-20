import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer, type Server } from 'node:http'
import { join } from 'node:path'
import { createPdfStudioApi } from '../src/host/server'
import { PdfStudioService } from '../src/host/service'
import { makeSamplePdf, withTempDir } from './helpers'

async function startServer(service: PdfStudioService): Promise<{ server: Server; base: string }> {
  const handler = createPdfStudioApi(service)
  const server = createServer((request, response) => { void handler(request, response) })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => { resolve() })
  })
  const address = server.address()
  assert.ok(address !== null && typeof address === 'object')
  return { server, base: `http://127.0.0.1:${address.port}/pdf-studio-api` }
}

async function stopServer(server: Server): Promise<void> {
  await new Promise<void>((resolve) => {
    server.close(() => { resolve() })
    server.closeAllConnections()
  })
}

test('the HTTP API serves projects, uploads, previews, exports, and revision conflicts', async () => {
  await withTempDir('pdf-studio-api', async (directory) => {
    const service = new PdfStudioService({ root: join(directory, 'library') })
    const { server, base } = await startServer(service)
    try {
      const health = await fetch(`${base}/health`)
      assert.equal(health.status, 200)
      assert.equal((await health.json() as { ok: boolean }).ok, true)

      const emptyList = await fetch(`${base}/projects`)
      assert.deepEqual((await emptyList.json() as { projects: unknown[] }).projects, [])

      const createdResponse = await fetch(`${base}/projects`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'HTTP project', blankPage: false }),
      })
      assert.equal(createdResponse.status, 201)
      const created = await createdResponse.json() as { project: { id: string; revision: number; pages: unknown[] } }
      assert.equal(created.project.pages.length, 0)
      const projectId = created.project.id

      const upload = await fetch(`${base}/projects/${projectId}/sources?name=report.pdf&attach=1`, {
        method: 'POST',
        headers: { 'content-type': 'application/pdf' },
        body: await makeSamplePdf() as unknown as BodyInit,
      })
      assert.equal(upload.status, 201)
      const uploaded = await upload.json() as { project: { revision: number; pages: unknown[] }; pages: unknown[] }
      assert.equal(uploaded.project.pages.length, 2)
      assert.equal(uploaded.pages.length, 2)

      const getResponse = await fetch(`${base}/projects/${projectId}`)
      assert.equal(getResponse.status, 200)
      const fetched = await getResponse.json() as { project: { revision: number; name: string; meta: Record<string, unknown>; sources: unknown[]; pages: unknown[]; annotations: unknown[] } }
      assert.equal(fetched.project.name, 'HTTP project')

      const draft = {
        revision: fetched.project.revision,
        name: 'HTTP project edited',
        meta: { title: 'HTTP title' },
        sources: fetched.project.sources,
        pages: fetched.project.pages,
        annotations: fetched.project.annotations,
      }
      const savedResponse = await fetch(`${base}/projects/${projectId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(draft),
      })
      assert.equal(savedResponse.status, 200)
      const saved = await savedResponse.json() as { project: { revision: number } }
      assert.equal(saved.project.revision, fetched.project.revision + 1)

      const staleResponse = await fetch(`${base}/projects/${projectId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(draft),
      })
      assert.equal(staleResponse.status, 409)
      assert.equal((await staleResponse.json() as { error: { code: string } }).error.code, 'CONFLICT')

      const staleExport = await fetch(`${base}/projects/${projectId}/export.pdf?revision=${fetched.project.revision}`)
      assert.equal(staleExport.status, 409)
      assert.equal((await staleExport.json() as { error: { code: string } }).error.code, 'CONFLICT')

      const preview = await fetch(`${base}/projects/${projectId}/preview.pdf?annotations=0`)
      assert.equal(preview.status, 200)
      assert.equal(preview.headers.get('content-type'), 'application/pdf')
      const previewBytes = new Uint8Array(await preview.arrayBuffer())
      assert.equal(new TextDecoder('latin1').decode(previewBytes.subarray(0, 5)), '%PDF-')

      const exported = await fetch(`${base}/projects/${projectId}/export.pdf?revision=${saved.project.revision}`)
      assert.equal(exported.status, 200)
      assert.match(exported.headers.get('content-disposition') ?? '', /^attachment;/)
      assert.equal(new TextDecoder('latin1').decode(new Uint8Array(await exported.arrayBuffer()).subarray(0, 5)), '%PDF-')

      const badUpload = await fetch(`${base}/projects/${projectId}/sources?name=bad.bin&attach=0`, {
        method: 'POST',
        body: new Uint8Array([1, 2, 3, 4]),
      })
      assert.equal(badUpload.status, 415)
      assert.equal((await badUpload.json() as { error: { code: string } }).error.code, 'UNSUPPORTED_MEDIA')

      const deleted = await fetch(`${base}/projects/${projectId}`, { method: 'DELETE' })
      assert.equal(deleted.status, 200)
      const gone = await fetch(`${base}/projects/${projectId}`)
      assert.equal(gone.status, 404)
      assert.equal((await gone.json() as { error: { code: string } }).error.code, 'PROJECT_NOT_FOUND')
    } finally {
      await stopServer(server)
    }
  })
})
