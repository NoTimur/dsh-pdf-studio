import test from 'node:test'
import assert from 'node:assert/strict'
import { access, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const path = (...parts: string[]): string => join(root, ...parts)
const exists = async (file: string): Promise<boolean> => access(file).then(() => true, () => false)

test('package exports and display resources cover the Host, Client, and Plugin Manager faces', async () => {
  const manifest = JSON.parse(await readFile(path('package.json'), 'utf8')) as {
    name: string
    exports: Record<string, unknown>
    files: string[]
    dsh: { bundle: { patch: string }; client: { platform: string } }
    engines: { dsh: string }
    dependencies: Record<string, string>
  }
  assert.equal(manifest.name, 'dsh-pdf-studio')
  assert.equal(manifest.exports['.'] ?? manifest.exports['./client'], './lib/index.js')
  assert.equal(manifest.exports['./client'], './lib/client.js')
  assert.equal(manifest.exports['./icon'], './icon.svg')
  assert.equal(manifest.exports['./locale/*.json'], './locale/*.json')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.equal(manifest.engines.dsh, '^0.3.0-rc.4')
  for (const required of ['lib', 'assets', 'docs', 'licenses', 'locale/*.json', 'cordis.patch.yml', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(manifest.files.includes(required), `files must include ${required}`)
  }
  for (const runtime of ['lib/index.js', 'lib/client.js', 'cordis.patch.yml', 'icon.svg', 'assets/fonts/NotoSans-Regular.ttf', 'assets/pdfjs/pdf.worker.min.mjs']) {
    assert.equal(await exists(path(runtime)), true, `${runtime} must exist`)
  }
  assert.equal(typeof manifest.dependencies['tesseract.js'], 'string')
  assert.equal(typeof manifest.dependencies['@napi-rs/canvas'], 'string')
})

test('English and Russian Plugin Manager metadata has valid detail images and icons', async () => {
  for (const language of ['en', 'ru', 'zh']) {
    const locale = JSON.parse(await readFile(path('locale', `${language}.json`), 'utf8')) as {
      meta: { title: string; description: string; detail: string }
    }
    assert.equal(locale.meta.title, 'PDF Studio')
    assert.ok(locale.meta.description.length > 200, `${language} description should explain the capability and limits`)
    assert.match(locale.meta.description, /pdf_studio_\*/)
    assert.match(locale.meta.detail, /^docs\/DETAIL(\.[a-z]+)?\.md$/)
    const detail = (await readFile(path(locale.meta.detail), 'utf8')).trim()
    assert.equal(detail.split('\n').length, 1, `${language} detail document must be one image line`)
    const image = /^!\[[^\]]+\]\(([^)]+)\)$/.exec(detail)
    assert.ok(image, `${language} detail document must contain a Markdown image`)
    const imagePath = join(path('docs'), image[1]!)
    assert.equal(await exists(imagePath), true, `${language} detail image must exist`)
    const imageStat = await stat(imagePath)
    assert.ok(imageStat.size < 5 * 1024 * 1024, 'detail image must stay below the 5 MiB Host limit')
    assert.equal((await readFile(imagePath, 'utf8')).includes('<text'), false, 'detail images avoid font-dependent lettering')
  }
  const icon = await stat(path('icon.svg'))
  assert.ok(icon.size < 256 * 1024, 'icon must stay below 256 KiB')
  const iconText = await readFile(path('icon.svg'), 'utf8')
  assert.equal(/<script|<style|<foreignObject|<image\b/i.test(iconText), false, 'icon must be self-contained geometry')
})

test('the packed surface includes every asset needed at runtime', async () => {
  for (const runtime of [
    'assets/fonts/NotoSans-Regular.ttf',
    'assets/fonts/NotoSans-Bold.ttf',
    'assets/fonts/NotoSans-Italic.ttf',
    'assets/fonts/NotoSans-BoldItalic.ttf',
    'assets/fonts/OFL.txt',
    'assets/fonts/OFL-Liberation.txt',
    'assets/fonts/NotoSerif-Regular.ttf',
    'assets/fonts/LiberationSerif-Regular.ttf',
    'assets/fonts/LiberationMono-Regular.ttf',
    'assets/fonts/LiberationSansNarrow-Regular.ttf',
    'assets/pdfjs/pdf.worker.min.mjs',
    'assets/pdfjs/cmaps/Adobe-Japan1-UCS2.bcmap',
    'assets/pdfjs/standard_fonts/FoxitFixed.pfb',
    'assets/pdfjs/wasm/openjpeg.wasm',
    'assets/ocr/eng.traineddata.gz',
    'assets/ocr/rus.traineddata.gz',
    'assets/ocr/tesseract-core-simd-lstm.wasm',
    'docs/preview.svg',
    'docs/DETAIL.md',
    'docs/DETAIL.ru.md',
    'THIRD_PARTY_NOTICES.md',
    'licenses/pdf-lib-LICENSE.md',
    'licenses/pdfjs-dist-LICENSE.txt',
    'licenses/tesseract.js-LICENSE.md',
    'licenses/tesseract.js-core-LICENSE.txt',
    'licenses/napi-rs-canvas-LICENSE.txt',
    'licenses/tessdata-LICENSE.txt',
    'licenses/Liberation-OFL.txt',
    'licenses/NotoSerif-OFL.txt',
  ]) {
    assert.equal(await exists(path(runtime)), true, `${runtime} is part of the package surface`)
  }
})
