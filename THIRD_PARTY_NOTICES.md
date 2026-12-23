# Third-party notices

PDF Studio is distributed under the MIT License in [LICENSE](LICENSE). Its
built artifacts include or serve the components below. Their license texts are
kept in [licenses/](licenses) and beside the files under `assets/pdfjs/`.

## Bundled in the Host plugin

| Component | Version | License |
| --- | --- | --- |
| [pdf-lib](https://github.com/Hopding/pdf-lib) | 1.17.1 | MIT |
| [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) | 1.1.1 | MIT |
| [@pdf-lib/standard-fonts](https://github.com/Hopding/standard-fonts) | 1.0.0 | MIT |
| [@pdf-lib/upng](https://github.com/Hopding/upng) | 1.0.1 | MIT |
| [pako](https://github.com/nodeca/pako) | 1.0.11 | MIT and Zlib |
| [tslib](https://github.com/Microsoft/tslib) | 1.14.1 | 0BSD |
| [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | 5.4.394 | Apache-2.0 |
| [Tesseract.js](https://github.com/naptha/tesseract.js) | 7.0.0 | Apache-2.0 |
| [tesseract.js-core](https://github.com/naptha/tesseract.js-core) | 7.0.0 | Apache-2.0 |

## Bundled in the browser plugin

| Component | Version | License |
| --- | --- | --- |
| [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | 5.4.394 | Apache-2.0 |

PDF.js static assets served from `/pdf-studio-assets/` come from `pdfjs-dist`:
`pdf.worker.min.mjs`, `cmaps/`, `standard_fonts/`, and `wasm/`. The Foxit and
Liberation font licenses, cmap notices, OpenJPEG and QCMS notices, and the
Apache-2.0 text are included in those directories.

## Fonts

| Component | License |
| --- | --- |
| [Noto Sans](https://github.com/notofonts/noto-fonts) Regular, Bold, Italic, Bold Italic | SIL Open Font License 1.1 |
| [Noto Serif](https://github.com/notofonts/noto-fonts) Regular, Bold, Italic, Bold Italic | SIL Open Font License 1.1 |
| [Liberation](https://github.com/liberationfonts/liberation-fonts) Serif, Mono, Sans Narrow (regular, bold, italic, bold italic) | SIL Open Font License 1.1 |

The OFL texts are in [assets/fonts/OFL.txt](assets/fonts/OFL.txt),
[assets/fonts/OFL-Liberation.txt](assets/fonts/OFL-Liberation.txt),
[licenses/NotoSans-OFL.txt](licenses/NotoSans-OFL.txt),
[licenses/NotoSerif-OFL.txt](licenses/NotoSerif-OFL.txt), and
[licenses/Liberation-OFL.txt](licenses/Liberation-OFL.txt).

## OCR models and page rasterization

| Component | Version | License |
| --- | --- | --- |
| [Tesseract traineddata](https://github.com/tesseract-ocr/tessdata_best) (`eng`, `rus`, `4.0.0_best_int`) | — | Apache-2.0 |
| [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) | 0.1.100 | MIT |

The OCR models and LSTM core are bundled under `assets/ocr/`. Their license
texts are in [licenses/tessdata-LICENSE.txt](licenses/tessdata-LICENSE.txt) and
[licenses/tesseract.js-core-LICENSE.txt](licenses/tesseract.js-core-LICENSE.txt).
The `@napi-rs/canvas` runtime dependency includes a prebuilt Skia binary
distributed under Skia's BSD-3-Clause license; see the upstream package for
its notices. `tesseract.js` and its transitive npm dependencies are installed
with their own license files in `node_modules/`.

## Runtime peers

The browser plugin uses React and React DOM provided by the DeepSeek Harness
client runtime; they are not bundled here. The Host plugin uses DeepSeek
Harness services (`@deepseek-ai/cordis`, `@deepseek-ai/dsh-tools`) supplied by
the installed DSH version.
