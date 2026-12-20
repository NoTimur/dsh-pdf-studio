<div align="center">
<img src="icon.svg" width="88" height="88" alt="PDF Studio 图标" />
<h1>PDF Studio</h1>
<p><strong>一个运行在 <a href="https://github.com/deepseek-ai/deepseek-harness">DeepSeek Harness</a> 中的本地优先 PDF 编辑器。</strong><br />
无需离开 DeepSeek Harness，即可编辑已有文本、添加标注、签名、调整页面顺序、合并和导出 PDF——从侧边栏或对话旁都能操作——并让智能体处理同一批项目。</p>
<p>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/actions/workflows/ci.yml"><img src="https://github.com/NoTimur/dsh-pdf-studio/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/releases"><img src="https://img.shields.io/github/v/release/NoTimur/dsh-pdf-studio?style=flat-square" alt="最新版本" /></a>
  <a href="https://github.com/deepseek-ai/deepseek-harness"><img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.4-4f7cff?style=flat-square" alt="DSH ^0.3.0-rc.4" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22c55e?style=flat-square" alt="MIT 许可证" /></a>
  <a href="https://github.com/NoTimur/dsh-pdf-studio/stargazers"><img src="https://img.shields.io/github/stars/NoTimur/dsh-pdf-studio?style=flat-square&amp;color=f5b942" alt="GitHub 星标" /></a>
</p>
<img src="docs/hero.svg" width="920" alt="PDF Studio 工作区：页面缩略图、示例 PDF 页面、编辑文本工具和样式检查器。" />
<sub>界面示意图 · 左侧边栏或对话旁 · 英文、俄文和简体中文界面 · 浅色和深色主题</sub>
<sub><a href="README.md">English</a> · <a href="README.ru.md">Русский</a> · <b>简体中文</b></sub>
</div>

---

[安装](#安装) · [快速开始](#快速开始) · [你可以做什么](#你可以做什么) · [智能体工具](#智能体工具) · [限制](#限制)

PDF Studio 是 DeepSeek Harness 中一个简洁的本地优先 PDF 工作区。放入文档，编辑文字或添加标注，整理页面，然后导出完成的 PDF。可以从左侧边栏打开它，或在聊天输入框中点击 **PDF Studio**，将其显示在对话旁。项目保存在你的 DSH 配置中，下次打开面板时即可继续使用。

你的智能体可以通过五个 `pdf_studio_*` 工具处理同一批项目：从会话文件创建项目、检查页面和标注、应用编辑并导出。无需单独的 PDF 库或样板代码。

> [!TIP]
> **从这里开始。** 安装一次，刷新 DSH Web 页面，然后从左侧边栏打开 **PDF Studio**。为了让对话保持可见，请点击聊天输入框中的 **PDF Studio** 按钮，编辑器会在右侧边栏打开。

> [!NOTE]
> **本地运行。** 编辑器和 PDF 生成完全在本机运行。PDF Studio 不发起任何对外网络请求，没有账户系统，也不收集遥测数据。唯一需要了解的边界是智能体：当模型调用 `pdf_studio_*` 工具时，返回的项目数据（名称、元数据、标注文本和坐标）会成为模型对话的一部分。

## 你可以做什么

- **打开任意文件，直接拖入。** 从磁盘选择 PDF，或将其拖入文件库。**新建空白 PDF** 会创建一个单页 A4 项目。
- **编辑已有文本。** 选择 **编辑文本**，点击页面上的任意水平文本行并输入。PDF Studio 会采样周围的背景色和文字颜色，尽可能沿用字号与字重，并在该行上放置一个真实的文本标注。较长的编辑内容会在文本框内换行，而不会重新排版页面其余部分。
- **实时添加标注。** 添加文本框、高亮标记、矩形和用于签名的手绘笔迹。文本会自动换行，使用内置的 Noto Sans，并支持拉丁字母、西里尔字母和希腊字母。
- **在对话旁打开。** 聊天输入框中的 **PDF Studio** 按钮会在右侧边栏打开一个 PDF Studio 标签页，让对话和文档并排显示。
- **使用真正的图像图章。** 插入 PNG 或 JPEG 格式的标志、签名和图章，并可调整不透明度。
- **直接操作。** 选中标注后，可以拖动它、通过八个控制柄调整大小、使用键盘微调，或在检查器中编辑其样式。
- **整理页面。** 旋转、删除、复制页面，通过拖放重新排序，插入空白页，以及将另一个 PDF 合并到文档中。
- **编辑属性。** 更改项目名称，以及 PDF 的标题、作者、主题和关键词。可见的元数据会写入导出文件。
- **放心编辑。** 撤销/重做、带未保存更改保护的自动保存，以及乐观修订检查会保护你的编辑。如果与其他标签页或智能体发生冲突，系统会给出提示，而不是静默覆盖。
- **导出干净的副本。** 预览和最终导出使用同一套页面模型和标注：浏览器在 PDF.js 之上渲染覆盖层，而导出则通过 pdf-lib 将相同的标注数据写入 PDF。
- **三种界面语言。** 英文、俄文和简体中文。

### 💬 在对话旁工作

<img src="docs/chat.svg" width="900" alt="DeepSeek Harness 聊天界面，输入框中有 PDF Studio 按钮，对话旁打开了 PDF Studio。" />

点击聊天输入框中的 **PDF Studio**，即可在右侧边栏打开编辑器。聊天内容保持可见；关闭该标签页即可回到全宽对话。

### ✨ 在 PDF Studio 中创建

<img src="docs/pdf-studio-welcome.png" width="440" alt="一页 PDF Studio 欢迎文档，包含深色页眉、蓝色提示框、工具列表、手绘签名和 REVIEWED 图章。" />

这个欢迎页最初是一张空白的 A4 页面。每个文本块、形状、手绘笔迹和图章都是在 PDF Studio 内添加后再导出的——没有导入源 PDF，也没有替换文字。[打开 PDF](examples/pdf-studio-welcome.pdf)。

### 🖼️ 编辑前后

<table>
<tr>
<td width="50%"><img src="docs/sample-before.png" alt="原始示例 PDF 页面" /></td>
<td width="50%"><img src="docs/sample-after.png" alt="在 PDF Studio 中编辑后的同一 PDF 页面：页眉备注、一处高亮和一个图像图章" /></td>
</tr>
<tr>
<td align="center"><sub>输入 — <a href="examples/quarterly-field-report.pdf">quarterly-field-report.pdf</a></sub></td>
<td align="center"><sub>输出 — <a href="examples/quarterly-field-report-reviewed.pdf">quarterly-field-report-reviewed.pdf</a></sub></td>
</tr>
</table>

*上图是 PDF Studio 的真实输出，并非效果图。带标注的页面是使用智能体工具从内置示例生成的。签名页同样位于[导出的 PDF](examples/quarterly-field-report-reviewed.pdf)中。*

## 安装

### 环境要求

- 带有 Web UI 的 DeepSeek Harness（通常使用 `web` 配置）
- `PATH` 中有可用的 `pnpm`——`dsh plugin` 会将插件管理转交给 pnpm
- DSH `0.3.0-rc.4` 或兼容的 `0.3.x` 版本
- 你的 DSH 版本所要求的 Node.js 版本（0.3.0-rc.4 面向 Node `24.22.3+`）

### 从 GitHub 安装

```sh
dsh plugin --profile web add github:NoTimur/dsh-pdf-studio
dsh web
```

已构建的 Host 包、浏览器包、PDF.js worker 和字体均已提交到仓库，因此从 GitHub 安装**不会**运行构建步骤，也不需要将包加入构建脚本允许列表。

如果 DSH Web 已在运行，请在安装后重启它。然后从左侧边栏打开 **PDF Studio**。

### 从本地克隆安装

```sh
git clone https://github.com/NoTimur/dsh-pdf-studio.git
cd dsh-pdf-studio
npm ci
dsh plugin --profile web add "$PWD"
dsh web
```

`npm ci` 仅在开发时需要。`lib/` 和 `assets/pdfjs/` 的输出已包含在仓库中。如果修改了源码，请先运行 `npm run build`，再重新加载插件。

### 卸载

```sh
dsh plugin --profile web remove dsh-pdf-studio
```

除非你自行删除该目录，否则项目会保留在 `$DSH_HOME/pdf-studio`。

## 快速开始

1. 点击左侧边栏中的 **PDF Studio**，或点击聊天输入框中的 **PDF Studio** 按钮，在对话旁打开它。
2. 打开一个 PDF，或将其拖入文件库。快速测试可使用内置的[示例报告](examples/quarterly-field-report.pdf)。
3. 选择一个工具——**选择**、**编辑文本**、**文本**、**高亮**、**矩形**、**绘制**或**图像**——然后直接在页面上操作。
4. 使用**页面**面板添加、导入、旋转、复制、删除页面，或拖动页面重新排序。
5. 在**检查器**中调整选中的标注：颜色、不透明度、字号、字重、对齐、描边或填充。未选中标注时，检查器会配置当前工具。
6. 打开**文档详情**，编辑项目名称和 PDF 元数据，或删除项目。
7. 点击**导出 PDF**。PDF Studio 会渲染当前项目，并将其作为下载发送到浏览器。

更改会自动保存到 DSH 配置。顶部栏会显示**正在保存…**、**已保存**或可重试的错误。如果在此期间项目被另一个标签页或智能体编辑过，你会看到**已在其他位置更改**的选项：重新加载最新版本，或保留你的版本。

### ⌨️ 键盘快捷键

| 操作 | 快捷键 |
| --- | --- |
| 选择 / 文本 / 编辑文本 / 高亮 / 矩形 / 绘制 / 图像工具 | `V` / `T` / `E` / `H` / `R` / `P` / `I` |
| 删除选中的标注 | `Delete` 或 `Backspace` |
| 微调选中的标注 | 方向键（`Shift` = 10 pt） |
| 撤销 / 重做 | `Ctrl/⌘+Z` / `Ctrl/⌘+Shift+Z` 或 `Ctrl/⌘+Y` |
| 立即保存 | `Ctrl/⌘+S` |
| 编辑选中的文本标注 | `Enter` |
| 应用文本编辑 | `Ctrl/⌘+Enter` |
| 取消编辑 / 返回选择 / 取消选择 | `Esc` |

在输入框中输入时，快捷键会被忽略。

## 智能体工具

PDF Studio 注册了五个工具。它们与编辑器操作同一批已存储的项目，并返回简洁的 JSON。

| 工具 | 功能 |
| --- | --- |
| `pdf_studio_list` | 列出项目及其 ID、页面和标注数量、修订版本和更新时间。 |
| `pdf_studio_create` | 从工作区中的 PDF 路径或空白 A4 文档创建项目。 |
| `pdf_studio_inspect` | 读取项目的元数据、页面和标注。编辑前请先调用此工具。 |
| `pdf_studio_edit` | 按顺序以原子方式应用一组页面、元数据和标注操作。 |
| `pdf_studio_export` | 渲染项目并将 PDF 写入会话工作区。 |

`pdf_studio_edit` 支持以下操作：

- `rename`、`set_metadata`
- `rotate_page`、`rotate_all`、`delete_pages`、`duplicate_pages`、`move_page`、`insert_blank_page`
- `remove_annotations`、`update_annotation`
- `import_pdf`
- `add_text`、`add_highlight`、`add_rect`、`add_ink`、`add_image`

坐标以显示页面中的 PDF 点为单位，原点位于左上角，与编辑器使用的模型一致。旋转为顺时针方向。`pdf_studio_export` 默认在会话工作目录中写入新文件；除非传入 `output_path`，否则不会覆盖已有文件。

可以在 DSH 会话中尝试以下提示：

> 在 PDF Studio 中打开 `dsh-pdf-studio/examples/quarterly-field-report.pdf`。高亮执行摘要的第一句，在页眉中添加一条“REVIEWED · 24 SEP”备注，为附录签名，设置 PDF 标题和作者，然后将其导出为 `quarterly-field-report-reviewed.pdf`。

典型的调用序列如下：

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

## 🛠️ PDF Studio 如何编辑 PDF

PDF Studio 会保持源页面不变，并根据显式的页面列表和一层标注来构建文档：

- **源 PDF** 只会复制到项目文件库一次。
- 每个页面都会记录其源页面、旋转角度以及可见 CropBox 的大小和原点，因此标注会与 PDF.js 显示的内容完全对应。删除、复制、重新排序、旋转和插入操作都会修改这个列表。
- 标注与源文件分开存储。编辑器会在实时 PDF.js 预览之上绘制标注；导出时则使用 pdf-lib 将同样的对象绘制到 PDF 中。
- 另一个 PDF 可以作为额外的源文件合并进来。图像也是额外的可复用源文件，由图像标注引用。

这种设计使页面操作具有非破坏性，并在输入时保持预览流畅。它也界定了 PDF Studio **不会**做的事：

- **它不会重写已有的 PDF 文本。** **编辑文本**会在采样的背景覆盖层上放置一个真实的文本标注；原始文本仍保留在下层，并且依然可搜索、可提取。文本框、高亮、矩形和手绘笔迹同样是覆盖层。
- **文本编辑按行进行，且仅支持水平文本。** 较长的编辑内容会在文本框内换行，而不会重排周围的页面内容。受保护或扫描得到的文本仍需要 OCR 工具，而 PDF Studio 不包含这类工具。
- **有填充的矩形并不是真正的涂黑删除。** 用形状覆盖内容只会将其从视觉上隐藏，原始文本和图像仍留在导出的 PDF 中，并且仍可被提取。请勿使用 PDF Studio 对机密文档进行脱敏处理。
- **不支持填写 AcroForm、OCR 或编辑嵌入图像。** 这些工作流需要 PDF Studio 未包含的工具。
- **受密码保护的 PDF 会被拒绝。** 请移除密码后重新导入该文件。
- **标注文本使用内置的 Noto Sans。** 支持拉丁字母、西里尔字母和希腊字母。表情符号和 CJK 字符在导出时会被替换为 `?`。
- **缩略图只显示基础页面。** 标注会实时显示在画布和导出的 PDF 中。

### 限制

| 限制 | 值 |
| --- | --- |
| 源文件大小 | 128 MB |
| 每个项目的页数 | 500 |
| 每个项目的源 PDF 数 | 2,000 |
| 每个项目的标注数 | 5,000 |
| 存储的项目 JSON | 8 MB |
| 图像标注 | PNG 和 JPEG |
| 页面边长 | 36–20,000 pt |
| 每条标注的手绘点数 | 20,000 |

标注会作为页面内容写入导出文件。如果之后需要修改，请保留 PDF Studio 项目，而不是编辑导出的 PDF。

## 配置

该插件包会插入一行 Host 配置：

```yaml
# cordis.patch.yml
- insert:
    - id: pdf-studio
      name: 'dsh-pdf-studio'
```

可选的 `root` 配置用于更改项目文件库所在的位置。默认值为 `$DSH_HOME/pdf-studio`（通常为 `~/.dsh/pdf-studio`）。可在配置补丁中设置：

```yaml
# $DSH_HOME/profiles/web/cordis.patch.yml
- id: pdf-studio
  config:
    root: /path/to/pdf-library
```

也可以在启动 DSH 之前设置 `DSH_PDF_STUDIO_HOME`。配置补丁中的一行会替换该行的完整配置，因此请保持为单个条目。

### 数据与隐私

一个项目目录包含：

```text
$DSH_HOME/pdf-studio/
└── projects/
    └── prj_…/
        ├── project.json          # page list, annotations, metadata, revision
        └── sources/
            ├── src_….pdf          # imported original PDFs
            └── src_….img          # imported PNG/JPEG images
```

- 导入时会将所选文件复制到文件库。原始文件永远不会被修改。
- 导出内容按需生成；除非智能体将导出结果写入工作区，否则不会存储。
- 删除项目会移除其目录。文件库之外的文件不受影响。
- `/pdf-studio-api` 下的浏览器 API 使用 DSH 的已认证 Web 路由策略。`/pdf-studio-assets` 下的 PDF.js worker 和字体资源是公开的静态文件，不包含任何项目数据。
- Host 不会发起对外网络请求；它只提供本地面板和工具。如果智能体使用 `pdf_studio_*` 工具，工具结果会成为对话的一部分，并按照你的模型提供商的政策处理。

## 🧭 各部分如何协同工作

```mermaid
flowchart LR
  UI["PDF Studio panel<br/>(React, PDF.js preview)"] -->|"same-origin JSON + PDF bytes<br/>authenticated"| API["Host plugin<br/>/pdf-studio-api"]
  Agent["Agent tools<br/>pdf_studio_*"] --> Service["PdfStudioService"]
  API --> Service
  Service --> Library[("Project library<br/>project.json + sources")]
  Service --> Builder["pdf-lib + Noto Sans<br/>page materializer"]
  UI --> Worker["PDF.js worker + cMaps<br/>/pdf-studio-assets"]
  Service --> Builder
```

- **Host 插件**负责文件库、校验、乐观修订、页面生成以及已认证的 HTTP API。
- **浏览器插件**注册全局侧边栏入口和主面板，渲染 PDF.js 预览、叠加实时标注，并处理所有直接操作。
- **共享模型**（`src/shared/model.ts`）包含编辑器和智能体工具共用的页面、标注、旋转和校验操作（均为纯函数）。
- **智能体工具**调用与界面相同的服务方法。

### HTTP API

这些路由供浏览器面板使用。它们位于 `/pdf-studio-api` 下，需要 DSH Web 认证，并返回带有稳定 `code` 的 JSON 错误。

| 方法 | 路由 | 用途 |
| --- | --- | --- |
| `GET` | `/health` | 存活状态、文件库根目录和扫描警告 |
| `GET` / `POST` | `/projects` | 列出项目 / 创建空项目或单页项目 |
| `GET` | `/projects/:id` | 项目文档和摘要 |
| `PUT` | `/projects/:id` | 使用预期的 `revision` 保存完整草稿 |
| `DELETE` | `/projects/:id` | 删除项目及其已存储的源文件 |
| `POST` | `/projects/:id/sources?name=…&attach=0\|1` | 导入 PDF/PNG/JPEG；可选择追加其页面 |
| `GET` | `/projects/:id/sources/:sourceId` | 原始源文件字节 |
| `GET` | `/projects/:id/preview.pdf?annotations=0` | 基础页面预览 PDF；不带 `annotations=0` 时包含标注 |
| `GET` | `/projects/:id/export.pdf` | 作为附件下载的最终带标注 PDF |

## ⚙️ 开发

```sh
npm ci
npm run typecheck
npm test
npm run build
```

测试套件覆盖共享的页面与标注模型、PDF 导入与导出、加密/无效输入、乐观修订冲突、HTTP API、静态资源服务以及端到端的智能体工具流程。PDF 文本断言使用 PDF.js 的文本提取，因此会验证标注文本和页面操作是否确实写入生成的 PDF。

| 脚本 | 功能 |
| --- | --- |
| `npm run build` | 构建 `lib/index.js` 和 `lib/client.js`，并根据锁定的 `pdfjs-dist` 版本刷新 `assets/pdfjs/`。 |
| `npm run typecheck` | 以 `noEmit` 模式运行 TypeScript。 |
| `npm test` | 通过 `tsx` 运行 Node 测试套件。 |
| `npm run example` | 重新生成 [examples/quarterly-field-report.pdf](examples/quarterly-field-report.pdf)。 |
| `npm run check` | 类型检查 + 测试。 |

`lib/` 和 `assets/pdfjs/` 是有意提交的：从 GitHub 安装插件不应需要构建。CI 工作流会重新构建它们，并验证提交的输出与源码一致。

```
dsh-pdf-studio/
├── src/
│   ├── shared/       model, types, validation, stable errors
│   ├── host/         storage, PDF builder, HTTP API, static assets, agent tools
│   └── client/       library screen, editor, annotation layer, PDF.js preview, locales, styles
├── assets/
│   ├── fonts/        bundled Noto Sans (OFL)
│   └── pdfjs/        worker, cMaps, standard fonts, WASM decoders
├── docs/             plugin detail image + README renders
├── examples/         sample input, stamp, and annotated output
├── tests/            Node tests
├── locale/           Plugin Manager metadata (en, ru)
├── lib/              built Host and browser bundles
├── cordis.patch.yml  bundle patch
└── icon.svg
```

## 🙏 致谢

PDF Studio 得益于出色的开源工作：

- [PDF.js](https://github.com/mozilla/pdf.js) — PDF 渲染和文本提取（Apache-2.0）
- [pdf-lib](https://github.com/Hopding/pdf-lib) — PDF 文档构建、页面复制、元数据和嵌入（MIT）
- [@pdf-lib/fontkit](https://github.com/Hopding/fontkit) — 字体嵌入（MIT）
- [Noto Sans](https://github.com/notofonts/noto-fonts) — 标注和界面字体覆盖（SIL OFL 1.1）

完整的署名信息见[第三方声明](THIRD_PARTY_NOTICES.md)和 [licenses](licenses) 目录。

## 许可证

[MIT](LICENSE) © NoTimur
