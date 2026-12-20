import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { ASSET_PREFIX, createPdfStudioAssetHandler } from '../src/host/assets'

async function withAssetServer(run: (base: string) => Promise<void>): Promise<void> {
  const handler = createPdfStudioAssetHandler()
  const server = createServer((request, response) => { void handler(request, response) })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => { resolve() })
  })
  const address = server.address()
  assert.ok(address !== null && typeof address === 'object')
  try {
    await run(`http://127.0.0.1:${address.port}${ASSET_PREFIX}`)
  } finally {
    await new Promise<void>((resolve) => {
      server.close(() => { resolve() })
      server.closeAllConnections()
    })
  }
}

test('static PDF.js assets and bundled fonts are served with safe paths', async () => {
  await withAssetServer(async (base) => {
    const worker = await fetch(`${base}/pdf.worker.min.mjs`)
    assert.equal(worker.status, 200)
    assert.match(worker.headers.get('content-type') ?? '', /javascript/)
    assert.ok((await worker.arrayBuffer()).byteLength > 100_000)

    const font = await fetch(`${base}/fonts/NotoSans-Regular.ttf`)
    assert.equal(font.status, 200)
    assert.equal(font.headers.get('content-type'), 'font/ttf')
    const fontBytes = new Uint8Array(await font.arrayBuffer())
    assert.deepEqual([...fontBytes.slice(0, 4)], [0, 1, 0, 0])

    const cmap = await fetch(`${base}/cmaps/78-EUC-H.bcmap`)
    assert.equal(cmap.status, 200)
    assert.equal(cmap.headers.get('content-type'), 'application/octet-stream')

    const standardFont = await fetch(`${base}/standard_fonts/FoxitFixed.pfb`)
    assert.equal(standardFont.status, 200)

    assert.equal((await fetch(`${base}/fonts/%2e%2e/%2e%2e/package.json`)).status, 404)
    assert.equal((await fetch(`${base}/missing-file.mjs`)).status, 404)
    assert.equal((await fetch(`${base}/fonts/NotoSans-Regular.ttf`, { method: 'POST' })).status, 405)

    const head = await fetch(`${base}/fonts/NotoSans-Regular.ttf`, { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal((await head.arrayBuffer()).byteLength, 0)
  })
})
