<div align="center">
<img src="icon.svg" width="88" height="88" alt="PDF Studio icon" />
<h1>PDF Studio</h1>
<p><strong>A local-first PDF editor that lives inside <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a>.</strong><br />
Edit existing text, run local OCR, fill forms, redact content, annotate, sign, rearrange, merge, and export PDFs without leaving the harness — from the sidebar or beside a chat — and let your agent work on the same projects.</p>
<p>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/actions/workflows/ci.yml"><img src="https://github.com/NoTimur/dsh-pdf-studio/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/releases"><img src="https://img.shields.io/github/v/release/NoTimur/dsh-pdf-studio?style=flat-square" alt="Latest release" /></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.4-4f7cff?style=flat-square" alt="DSH ^0.3.0-rc.4" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT license" /></a>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/stargazers"><img src="https://img.shields.io/github/stars/NoTimur/dsh-pdf-studio?style=flat-square&amp;color=f5b942" alt="GitHub stars" /></a>
</p>
<img src="docs/hero.svg" width="920" alt="PDF Studio workspace: thumbnails, a sample PDF page, the Edit text tool, and the style inspector." />
<sub>Interface illustration · left sidebar or beside chat · English, Russian, and Simplified Chinese UI · Light and dark themes</sub>
<sub><b>English</b> · <a href="README.ru.md">Русский</a> · <a href="README.zh.md">简体中文</a></sub>
</div>

---

[Install](#install) · [Quick start](#quick-start) · [What's inside](#what-you-can-do) · [OCR, forms & redaction](#local-ocr-forms-and-redaction) · [Agent tools](#agent-tools) · [Limits](#limits)

**New in 0.3:** local OCR for English and Russian, PDF form filling, true page-flattening redaction, sticky notes, document search, and richer text formatting with five font families, underline, strikethrough, and an in-panel color picker.

PDF Studio is a calm, local-first workspace for PDFs inside DeepSeek Harness. Drop in a document, edit text or mark it up, recognize scanned text, fill forms, redact sensitive parts, tidy the pages, and export a finished PDF. Open it from the left sidebar, or click **PDF Studio** in a chat composer to keep it beside the conversation. Projects live in your DSH profile, ready the next time you open the panel.

Your agent can work on the same projects through seven `pdf_studio_*` tools: create one from a session file, inspect pages, annotations, OCR layers, and form fields, run OCR, apply edits and redactions, fill forms, and export. No separate PDF library or boilerplate needed.

> [!TIP]
> **Start here.** Install once, refresh DSH Web, then open **PDF Studio** in the left sidebar. To keep the conversation in view, click the **PDF Studio** chip in the chat composer and the editor opens in the right sidebar.

> [!NOTE]
> **Local by design.** The editor and PDF generation run entirely on this machine. PDF Studio makes no outbound network requests, has no account system, and collects no telemetry. The one boundary to know about is the agent: when the model calls a `pdf_studio_*` tool, the returned project data (names, metadata, annotation text, and coordinates) becomes part of the model conversation.

## What you can do

- **Open anything, drop anything.** Pick a PDF from disk or drag it onto the library. **Blank PDF** starts a one-page A4 project.
- **Edit the text that is already there.** Choose **Edit text**, click any horizontal line on the page, and type. PDF Studio samples the surrounding background and text colour, carries over font size and weight where it can, and places a real text annotation over the line. Longer edits wrap inside the text box rather than reflowing the rest of the page. On scanned pages, run OCR first and the recognized lines become editable in the same way.
- **Annotate live.** Add text boxes, highlighter marks, rectangles, **Strikethrough**, **Underline**, **Note** stickies, and freehand ink for signatures. Text wraps, uses five bundled font families (Noto Sans, Noto Serif, Liberation Serif, Liberation Mono, and Liberation Sans Narrow), and supports bold, italic, underline, strikethrough, alignment, and Latin, Cyrillic, and Greek. The custom color control opens an in-panel HSL picker instead of a popup outside the sidebar. The separate **Underline** and **Strikethrough** tools draw free-standing rules anywhere on the page.
- **Recognize scanned text (OCR).** Open the **OCR** panel, choose English, Russian, or both, and recognize the current page or the whole document. Tesseract runs locally with bundled models. OCR groups words into lines; when recognition finishes, **Edit text** is selected automatically and clicking any recognized block opens that whole line for editing. Recognized text is searchable in the app and exported as an invisible text layer so other PDF tools can search the result too.
- **Fill PDF forms.** PDF Studio discovers AcroForm fields when a PDF is imported. Open the **Form** panel to fill text fields, checkboxes, radio groups, and dropdowns. Values are written into the forms and flattened on export, so they survive page copying and open correctly elsewhere.
- **Remove content for real.** Mark areas with the **Redact** tool, review the dark boxes, then choose **Apply redactions**. Affected pages are flattened to images and the original page content is removed from the export, so the marked content is no longer extractable. Read the redaction note below before using it on pages whose other text you need to keep selectable.
- **Search every page.** The **Search** panel searches native text and invisible OCR text across the document and jumps to matching passages, highlighting them on the page.
- **Open it beside the chat.** The composer's **PDF Studio** chip opens a PDF Studio tab in the right sidebar, so the conversation and the document stay side by side.
- **Use real image stamps.** Insert PNG or JPEG logos, signatures, and stamps, with adjustable opacity.
- **Direct manipulation.** Select an annotation, drag it, resize it from eight handles, nudge it with the keyboard, or edit its style in the inspector.
- **Organize pages.** Rotate, delete, duplicate, reorder by drag and drop, insert blank pages, and merge another PDF into the document.
- **Edit properties.** Change the project name and PDF title, author, subject, and keywords. The visible metadata is written to the export.
- **Work without fear.** Undo/redo, autosave with an unsaved-changes guard, and optimistic revision checks protect your edits. Conflicts with another tab or an agent are surfaced instead of silently overwritten.
- **Export a clean copy.** Preview and final export share the same page model and annotations: the browser renders overlays on top of PDF.js, while export burns the same annotation data into the PDF through pdf-lib.
- **Three interface languages.** English, Russian, and Simplified Chinese.

### 💬 Work beside the conversation

<img src="docs/chat.svg" width="900" alt="DeepSeek Harness chat with the PDF Studio button in the composer and PDF Studio open beside the conversation." />

Click **PDF Studio** in the chat composer to open the editor in the right sidebar. The chat stays visible; close the tab to return to a full-width conversation.

### ✨ Created in PDF Studio

<img src="docs/pdf-studio-welcome.png" width="440" alt="A one-page PDF Studio welcome document with a dark header, blue callout, tool list, ink signature, and REVIEWED stamp." />

This welcome page began as a blank A4 sheet. Every text block, shape, ink stroke, and stamp was added inside PDF Studio and then exported — no imported source PDF and no replaced text. [Open the PDF](examples/pdf-studio-welcome.pdf).

### 🖼️ Before and after

<table>
<tr>
<td width="50%"><img src="docs/sample-before.png" alt="Original sample PDF page" /></td>
<td width="50%"><img src="docs/sample-after.png" alt="The same PDF page after editing in PDF Studio: a header note, a highlight, and an image stamp" /></td>
</tr>
<tr>
<td align="center"><sub>Input — <a href="examples/quarterly-field-report.pdf">quarterly-field-report.pdf</a></sub></td>
<td align="center"><sub>Output — <a href="examples/quarterly-field-report-reviewed.pdf">quarterly-field-report-reviewed.pdf</a></sub></td>
</tr>
</table>

*The image above is the real output of PDF Studio, not a mockup. The annotated page was produced from the bundled sample using the agent tools. The signature page is also in the [exported PDF](examples/quarterly-field-report-reviewed.pdf).*

## Local OCR, forms, and redaction

The editor header adds **Search**, **OCR**, and **Form** buttons next to the Inspector toggle. Each opens a side panel; the agent can drive the same work through the PDF Studio tools.

### OCR

1. Open the **OCR** panel and choose a language: English, Russian, or English + Russian.
2. Click **Recognize this page** or **Recognize all pages**. Recognition runs through Tesseract.js with bundled models; no network is used.
3. When recognition finishes, **Edit text** is selected automatically. Click any recognized line to edit the whole block; OCR groups words into lines rather than separate per-word targets. Recognized text is searchable in the app and part of an invisible text layer in preview and export.

Recognition takes a few seconds per page the first time; later pages reuse the warm OCR engine. Decompressed language data is cached under `$DSH_HOME/pdf-studio/.ocr-cache`. Remove the text layer for one page or the whole project from the same panel. OCR covers English and Russian (Latin and Cyrillic) only; the bundled fonts cannot embed CJK text, so Chinese OCR is not included.

### Forms

When a PDF with AcroForm fields is imported, PDF Studio discovers the fields and lists them in the **Form** panel, grouped by page. Fill text fields, checkboxes, radio groups, and dropdowns there; read-only fields stay disabled. Signature fields are not filled by the panel — draw an ink signature with the **Draw** tool, or export and sign in another app.

Field values are written into the source forms and flattened when previewing and exporting. That makes them reliable in other viewers and while copying pages, but the exported PDF contains static values rather than interactive fields. Use **Refresh fields** after changing a source PDF.

### Redaction

1. Choose **Redact** and drag boxes over everything that must disappear.
2. Review the dark marks. At this stage they only cover content; the text is still in the PDF.
3. Click the redaction button in the header or Inspector and confirm **Remove permanently**.

Applying redactions rasterizes each affected page at 200 DPI, paints the marked boxes into the image, and replaces the page with that image. The original page content is no longer part of the project export, so the redacted text and images cannot be extracted from it. This is irreversible for the page content.

The OCR text layer and form fields attached to an affected page are cleared in the same step. Because the whole page becomes an image, **all text on that page stops being selectable and searchable**, including unmarked text. Other annotations on the page remain editable, and pages outside the redaction keep their text. If you need unmarked text to stay selectable, consider redacting a copy or splitting the content across pages first.

## Install

### Requirements

- DeepSeek Harness with the Web UI (a `web` profile is the common setup)
- `pnpm` available on `PATH` — `dsh plugin` forwards plugin management to pnpm
- DSH `0.3.0-rc.4` or a compatible `0.3.x` release
- The Node.js version required by your DSH release (0.3.0-rc.4 targets Node `24.22.3+`)
- OCR and redaction rendering use bundled `tesseract.js` models and `@napi-rs/canvas`; they install with the plugin and need no external binary or network access

### From GitHub

```sh
dsh plugin --profile web add github:NoTimur/dsh-pdf-studio
dsh web
```

The built Host bundle, browser bundle, PDF.js worker, fonts, and OCR models are committed to the repository, so installing from GitHub does **not** run a build step and does not require a package build-script allowlist entry.

If DSH Web is already running, restart it after installing. Then open **PDF Studio** in the left sidebar.

### From a local checkout

```sh
git clone https://github.com/NoTimur/dsh-pdf-studio.git
cd dsh-pdf-studio
npm ci
dsh plugin --profile web add "$PWD"
dsh web
```

`npm ci` is only needed for development. The `lib/` and `assets/pdfjs/` outputs are already in the repository. If you change the source, run `npm run build` before reloading the plugin.

### Uninstall

```sh
dsh plugin --profile web remove dsh-pdf-studio
```

Your projects stay in `$DSH_HOME/pdf-studio` unless you remove that directory yourself.

## Quick start

1. Click **PDF Studio** in the left sidebar, or click the **PDF Studio** chip in a chat composer to open it beside the conversation.
2. Open a PDF or drag it onto the library. For a quick test, use the bundled [sample report](examples/quarterly-field-report.pdf).
3. For a scanned page, open **OCR**, choose English, Russian, or both, and click **Recognize this page** or **Recognize all pages**.
4. Pick a tool from the toolbar — **Select**, **Edit text**, **Text**, **Highlight**, **Rectangle**, **Strikethrough**, **Underline**, **Draw**, **Note**, **Image**, or **Redact** — and work directly on the page.
5. Open **Form** to fill AcroForm fields, and **Search** to find text across every page, including OCR results.
6. To remove content for good, mark it with **Redact**, then click **Apply redactions** in the header or Inspector and confirm.
7. Use the **Pages** rail to add, import, rotate, duplicate, delete, or drag pages into a new order.
8. Adjust the selected annotation in the **Inspector**: color, opacity, font size, weight, alignment, stroke, or fill. With no annotation selected, the Inspector configures the active tool.
9. Open **Document details** to edit the project name and PDF metadata, or delete the project.
10. Press **Export PDF**. PDF Studio renders the current project and sends it to your browser as a download.

Changes are saved to the DSH profile automatically. The header shows **Saving…**, **Saved**, or a retryable error. If the project was edited in another tab or by the agent in the meantime, you get a **Changed elsewhere** choice: reload the latest version or keep your version.

### ⌨️ Keyboard shortcuts

| Action | Shortcut |
| --- | --- |
| Select / Text / Edit text / Highlight / Rectangle / Draw / Image tool | `V` / `T` / `E` / `H` / `R` / `P` / `I` |
| Strikethrough / Underline / Note / Redact tool | `S` / `U` / `N` / `X` |
| Delete selected annotation | `Delete` or `Backspace` |
| Nudge selected annotation | Arrow keys (`Shift` = 10 pt) |
| Undo / redo | `Ctrl/⌘+Z` / `Ctrl/⌘+Shift+Z` or `Ctrl/⌘+Y` |
| Save now | `Ctrl/⌘+S` |
| Edit selected text annotation | `Enter` |
| Apply text edit | `Ctrl/⌘+Enter` |
| Cancel edit / return to Select / deselect | `Esc` |

Shortcuts are ignored while you are typing in a field.

## Agent tools

PDF Studio registers seven tools. They operate on the same stored projects as the editor and return concise JSON.

| Tool | What it does |
| --- | --- |
| `pdf_studio_list` | List projects with ids, page and annotation counts, revisions, and update times. |
| `pdf_studio_create` | Create a project from a workspace PDF path or a blank A4 document. |
| `pdf_studio_inspect` | Read a project’s metadata, pages, annotations, OCR text-layer status, and AcroForm fields. Call this before editing. |
| `pdf_studio_edit` | Apply an ordered, atomic list of page, metadata, annotation, form, and OCR operations. |
| `pdf_studio_ocr` | Recognize text on scanned pages (English, Russian, or `eng+rus`) and store an invisible text layer. |
| `pdf_studio_redact` | Irreversibly apply redaction marks: flatten affected pages to images and remove their original content. |
| `pdf_studio_export` | Render the project and write a PDF into the session workspace. |

`pdf_studio_edit` supports these operations:

- `rename`, `set_metadata`
- `rotate_page`, `rotate_all`, `delete_pages`, `duplicate_pages`, `move_page`, `insert_blank_page`
- `remove_annotations`, `update_annotation`
- `import_pdf`
- `add_text`, `add_highlight`, `add_rect`, `add_ink`, `add_image`
- `add_strike`, `add_underline`, `add_note`, `add_redact`
- `set_form_field`, `remove_ocr`

Coordinates are PDF points in the displayed page with the origin at the top-left, the same model the editor uses. Rotations are clockwise. Notes are exported as PDF sticky-note annotations. Redaction marks are only visual until you call `pdf_studio_redact`; the separate tool makes it harder to sanitize a page by accident. `pdf_studio_export` defaults to a new file in the session working directory and will not overwrite an existing file unless you pass `output_path`.

Try this in a DSH session:

> Open `dsh-pdf-studio/examples/quarterly-field-report.pdf` in PDF Studio. Highlight the first sentence of the executive summary, add a “REVIEWED · 24 SEP” note in the header, sign the appendix, set the PDF title and author, and export it as `quarterly-field-report-reviewed.pdf`.

A typical call sequence looks like this:

```text
pdf_studio_create({ file_path: "quarterly-field-report.pdf" })
pdf_studio_inspect({ project_id })
pdf_studio_edit({
  project_id,
  operations: [
    { kind: "add_highlight", page_id, x: 54, y: 249, width: 298, height: 15 },
    { kind: "add_text", page_id, text: "REVIEWED · 24 SEP", x: 416, y: 28, width: 124, align: "right" }
  ]
})
pdf_studio_export({ project_id, output_path: "quarterly-field-report-reviewed.pdf" })
```

An OCR and redaction pass over the same project:

```text
pdf_studio_ocr({ project_id, language: "eng+rus" })
pdf_studio_edit({ project_id, operations: [
  { kind: "add_redact", page_id, x: 300, y: 640, width: 220, height: 28 }
] })
pdf_studio_redact({ project_id, page_ids: [pageId] })
```

## 🛠️ How PDF Studio edits a PDF

PDF Studio builds the document from an explicit page list plus layers of annotations, form values, and OCR text:

- A **source PDF** is copied into the project library once. Another PDF, or an image, can be merged/imported as an additional source.
- Each page records its source (a PDF page or a full-bleed image), rotation, and visible CropBox size/origin, so annotations follow exactly what PDF.js displays. Deleting, duplicating, reordering, rotating, and inserting changes this list.
- Annotations are stored separately from the source. The editor draws them over a live PDF.js preview; export draws the same objects into the PDF with pdf-lib.
- **OCR words** are stored per page and also written to preview/export as an invisible text layer in the bundled fonts.
- **Form field definitions and values** are stored in the project; export writes the values into the source AcroForm and flattens it so the values survive page copying.
- **Applying redactions** replaces each affected page with a full-page image rendered by PDF.js and `@napi-rs/canvas`, with the marked boxes painted in. The old page content is no longer referenced by the project.

That design keeps ordinary page edits non-destructive and previews fast while you type. It also defines the boundaries:

- **It does not rewrite existing PDF text.** **Edit text** places a real text annotation over a sampled background cover; the original text stays underneath and remains searchable and extractable. Text boxes, highlights, rectangles, rules, notes, and ink are overlays too.
- **Text editing is line-by-line and horizontal.** Longer edits wrap inside the text box instead of reflowing surrounding page content. Scanned pages become editable only after OCR.
- **OCR is local but limited to English and Russian.** Bundled Tesseract models cover Latin and Cyrillic scripts; Chinese OCR is not included because the bundled fonts cannot embed CJK text. Emoji and CJK annotation text still export as `?`.
- **Applying redactions flattens the entire page.** Marked content is physically removed from the export, but the page becomes an image and all text on it stops being selectable or searchable — including unmarked text. Redaction marks alone do not remove content.
- **Form values are flattened on export.** The exported PDF contains static appearances, not interactive AcroForm fields. Signature fields are not filled by the Form panel; draw a signature with **Draw** or sign elsewhere.
- **Password-protected PDFs are rejected.** Remove the password and import the file again.
- **Annotation text uses five bundled font families** (Noto Sans, Noto Serif, Liberation Serif, Liberation Mono, and Liberation Sans Narrow). Latin, Cyrillic, and Greek are covered. Emoji and CJK characters are replaced with `?` on export.
- **Thumbnails show base pages only.** Annotations appear live on the canvas and in the exported PDF.

### Limits

| Limit | Value |
| --- | --- |
| Source file size | 128 MB |
| Pages per project | 500 |
| Source PDFs per project | 2,000 |
| Annotations per project | 5,000 |
| OCR words per page | 20,000 |
| Form fields per project | 5,000 |
| OCR languages | `eng`, `rus`, `eng+rus` |
| Text font families | Noto Sans, Noto Serif, Liberation Serif, Liberation Mono, Liberation Sans Narrow |
| Applied redactions | Affected pages flattened to 200 DPI images |
| Stored project JSON | 8 MB |
| Image annotations | PNG and JPEG |
| Page edge size | 36–20,000 pt |
| Ink points per annotation | 20,000 |

Annotations are burned into exports as page content. If you need to change them later, keep the PDF Studio project rather than editing the exported PDF.

## Configuration

The bundle inserts one Host row:

```yaml
# cordis.patch.yml
- insert:
    - id: pdf-studio
      name: 'dsh-pdf-studio'
```

The optional `root` config changes where the project library lives. The default is `$DSH_HOME/pdf-studio` (usually `~/.dsh/pdf-studio`). Set it in your profile patch:

```yaml
# $DSH_HOME/profiles/web/cordis.patch.yml
- id: pdf-studio
  config:
    root: /path/to/pdf-library
```

or set `DSH_PDF_STUDIO_HOME` before starting DSH. A profile row replaces the complete config for that row, so keep it as one entry.

OCR workers stay warm for 90 seconds after a run. Set `DSH_PDF_STUDIO_OCR_IDLE_MS` to change that idle timeout in milliseconds.

### Data and privacy

A project directory contains:

```text
$DSH_HOME/pdf-studio/
├── .ocr-cache/                 # decompressed OCR language data
└── projects/
    └── prj_…/
        ├── project.json          # pages, annotations, OCR layers, form fields, metadata, revision
        └── sources/
            ├── src_….pdf          # imported original PDFs
            └── src_….img          # imported or redaction-flattened PNG/JPEG images
```

- Importing copies the chosen file into the library. The original file is never modified.
- OCR recognition and redaction rasterization run locally through bundled models and a canvas renderer; no page image or text is sent anywhere.
- Exports are generated on demand and are not stored unless the agent writes one to the workspace.
- Deleting a project removes its directory. Files outside the library are untouched.
- The browser API under `/pdf-studio-api` uses DSH’s authenticated Web route policy. PDF.js worker/font assets under `/pdf-studio-assets` are public static files and contain no project data.
- The Host makes no outbound network requests; it only serves the local panel and tools. If the agent uses a `pdf_studio_*` tool, the tool result becomes part of the conversation and is handled under your model provider’s policy.

## 🧭 How it fits together

```mermaid
flowchart LR
  UI["PDF Studio panel<br/>(React, PDF.js preview)"] -->|"same-origin JSON + PDF bytes<br/>authenticated"| API["Host plugin<br/>/pdf-studio-api"]
  Agent["Agent tools<br/>pdf_studio_*"] --> Service["PdfStudioService"]
  API --> Service
  Service --> Library[("Project library<br/>project.json + sources")]
  Service --> Builder["pdf-lib + bundled fonts<br/>page materializer"]
  Service --> OCR["Tesseract.js + bundled<br/>eng/rus models"]
  Service --> Render["PDF.js + @napi-rs/canvas<br/>page rasterizer"]
  UI --> Worker["PDF.js worker + cMaps<br/>/pdf-studio-assets"]
  Service --> Builder
```

- **Host plugin** owns the library, validation, optimistic revisions, page materialization, form handling, OCR, redaction rasterization, and the authenticated HTTP API.
- **Browser plugin** registers the sidebar entry, main panel, and chat-side editor, renders PDF.js previews, overlays live annotations, offers OCR/Form/Search panels, and handles direct manipulation.
- **Shared model** (`src/shared/model.ts`) contains the pure page, annotation, rotation, and validation operations used by both the editor and the agent tools.
- **Agent tools** call the same service methods as the UI.

### HTTP API

These routes are used by the browser panel. They live under `/pdf-studio-api`, require DSH Web authentication, and return JSON errors with a stable `code`.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Liveness, library root, and scan warnings |
| `GET` / `POST` | `/projects` | List projects / create an empty or one-page project |
| `GET` | `/projects/:id` | Project document and summary |
| `PUT` | `/projects/:id` | Save the full draft with an expected `revision` |
| `DELETE` | `/projects/:id` | Remove a project and its stored sources |
| `POST` | `/projects/:id/sources?name=…&attach=0\|1` | Import a PDF/PNG/JPEG; optionally append its pages |
| `GET` | `/projects/:id/sources/:sourceId` | Original source bytes |
| `POST` | `/projects/:id/ocr` | Run OCR on chosen pages and store their text layers |
| `POST` | `/projects/:id/ocr/clear` | Remove OCR text layers |
| `POST` | `/projects/:id/form/refresh` | Rediscover AcroForm fields from stored PDFs |
| `POST` | `/projects/:id/redactions/apply` | Apply redaction marks and flatten affected pages |
| `GET` | `/projects/:id/preview.pdf?annotations=0` | Base-page preview PDF; without `annotations=0` includes annotations |
| `GET` | `/projects/:id/export.pdf` | Final annotated PDF as an attachment |

## ⚙️ Development

```sh
npm ci
npm run typecheck
npm test
npm run build
```

The test suite covers the shared page/annotation model, PDF import and export, OCR on an image-only page, AcroForm extraction/fill/flatten, applying redactions, new annotation types, encrypted/invalid inputs, optimistic revision conflicts, the HTTP API, static asset serving, and end-to-end agent-tool flows. PDF text assertions use PDF.js extraction, so they verify that annotation, form, and OCR text actually reach the generated PDF.

| Script | What it does |
| --- | --- |
| `npm run build` | Builds `lib/index.js` and `lib/client.js` and refreshes `assets/pdfjs/` from the locked `pdfjs-dist` version. |
| `npm run typecheck` | Runs TypeScript in `noEmit` mode. |
| `npm test` | Runs the Node test suite through `tsx`. |
| `npm run example` | Regenerates [examples/quarterly-field-report.pdf](examples/quarterly-field-report.pdf). |
| `npm run check` | Typecheck + tests. |

`lib/`, `assets/pdfjs/`, and `assets/ocr/` are committed on purpose: installing the plugin from GitHub must not require a build or a model download. The CI workflow rebuilds them and verifies that the committed output matches the source.

```
dsh-pdf-studio/
├── src/
│   ├── shared/       model, types, validation, stable errors
│   ├── host/         storage, PDF builder, HTTP API, static assets, agent tools
│   └── client/       library screen, editor, annotation layer, OCR/Form/Search panels, locales, styles
├── assets/
│   ├── ocr/          Tesseract eng/rus models and LSTM core
│   ├── fonts/        bundled text fonts: Noto Sans, Noto Serif, Liberation (OFL)
│   └── pdfjs/        worker, cMaps, standard fonts, WASM decoders
├── docs/             plugin detail image + README renders
├── examples/         sample input, stamp, and annotated output
├── tests/            Node tests
├── locale/           Plugin Manager metadata (en, ru, zh)
├── lib/              built Host and browser bundles
├── cordis.patch.yml  bundle patch
└── icon.svg
```

## 🙏 Credits

PDF Studio stands on excellent open-source work:

- [PDF.js](https://github.com/mozilla/pdf.js) — PDF rendering and text extraction (Apache-2.0)
- [pdf-lib](https://github.com/Hopding/pdf-lib) — PDF document building, page copying, metadata, and embedding (MIT)
- [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) — font embedding (MIT)
- [Tesseract.js](https://github.com/naptha/tesseract.js) and [tesseract.js-core](https://github.com/naptha/tesseract.js-core) — local OCR engine (Apache-2.0)
- [Tesseract traineddata](https://github.com/tesseract-ocr/tessdata_best) — bundled English and Russian OCR models (Apache-2.0)
- [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) — server-side page rasterization for OCR and redaction (MIT)
- [Noto Sans](https://github.com/notofonts/noto-fonts) and [Noto Serif](https://github.com/notofonts/noto-fonts) — text and UI font coverage (SIL OFL 1.1)
- [Liberation Fonts](https://github.com/liberationfonts/liberation-fonts) — Liberation Serif, Mono, and Sans Narrow families (SIL OFL 1.1)

The [third-party notices](THIRD_PARTY_NOTICES.md) and [licenses](licenses) directory contain the full attribution details.

## License

[MIT](LICENSE) © NoTimur
