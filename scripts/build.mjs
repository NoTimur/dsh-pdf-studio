/**
 * Build PDF Studio's two faces:
 *
 *   lib/index.js   Host plugin: storage, HTTP API, tools (pdf-lib and fontkit bundled)
 *   lib/client.js  browser client in DSH's lazy-CJS module-loader envelope
 *
 * The browser build keeps React external. PDF.js is bundled; its worker, cMaps,
 * standard fonts, and WASM decoders are copied to assets/pdfjs and served by the
 * Host plugin's public static route.
 */
import { build } from 'esbuild'
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { builtinModules } from 'node:module'
import { fileURLToPath } from 'node:url'

const root = new URL('..', import.meta.url)
const rootPath = fileURLToPath(root)
const packageJson = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
const id = packageJson.name

await rm(new URL('lib', root), { recursive: true, force: true })
await mkdir(new URL('lib', root), { recursive: true })

const hostExternals = [
  ...builtinModules,
  ...builtinModules.map(name => `node:${name}`),
  '@deepseek-ai/cordis',
  '@deepseek-ai/dsh-tools',
  '@deepseek-ai/dsh-host-webserver',
  '@napi-rs/canvas',
  'tesseract.js',
]

await build({
  absWorkingDir: rootPath,
  entryPoints: ['src/host/index.ts'],
  outfile: 'lib/index.js',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'esm',
  sourcemap: false,
  legalComments: 'none',
  external: hostExternals,
  logLevel: 'info',
})

const client = await build({
  absWorkingDir: rootPath,
  entryPoints: ['src/client/index.tsx'],
  bundle: true,
  write: false,
  platform: 'browser',
  target: 'es2022',
  format: 'cjs',
  jsx: 'automatic',
  sourcemap: false,
  legalComments: 'none',
  minify: true,
  external: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'],
  define: {
    'process.env.NODE_ENV': '"production"',
  },
  logLevel: 'info',
})

const code = client.outputFiles[0]?.text
if (code === undefined) throw new Error('client build produced no JavaScript')

const indent = text => text.split('\n').map(line => (line === '' ? line : `    ${line}`)).join('\n')
const bundle = `window.__ModuleLoader__.load({
  id: ${JSON.stringify(id)},
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
${indent(code)}
    return module.exports;
  }
});
`
await writeFile(new URL('lib/client.js', root), bundle)

// Refresh the public PDF.js assets so they always match the bundled API version.
const pdfjsRoot = new URL('node_modules/pdfjs-dist/', root)
await rm(new URL('assets/pdfjs', root), { recursive: true, force: true })
await mkdir(new URL('assets/pdfjs', root), { recursive: true })
await cp(new URL('build/pdf.worker.min.mjs', pdfjsRoot), new URL('assets/pdfjs/pdf.worker.min.mjs', root))
await cp(new URL('cmaps', pdfjsRoot), new URL('assets/pdfjs/cmaps', root), { recursive: true })
await cp(new URL('standard_fonts', pdfjsRoot), new URL('assets/pdfjs/standard_fonts', root), { recursive: true })
try { await cp(new URL('wasm', pdfjsRoot), new URL('assets/pdfjs/wasm', root), { recursive: true }) } catch { /* optional */ }
try { await cp(new URL('LICENSE', pdfjsRoot), new URL('assets/pdfjs/LICENSE', root)) } catch { /* optional */ }

console.log(`built lib/index.js, lib/client.js, and PDF.js assets for ${id}`)
