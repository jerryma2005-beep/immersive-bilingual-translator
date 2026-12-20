# Third-party notices

本项目源代码以 [MIT License](./LICENSE) 发布。构建或运行时会使用下列第三方软件与随包资源，它们分别适用各自的许可证。
`node_modules` 中每个依赖包均附有其原始 LICENSE；本仓库只直接分发下列随扩展打包的资源与许可证文本。

## Runtime dependencies

| Package | Version | License | Project |
| --- | --- | --- | --- |
| `@pdf-lib/fontkit` | 1.1.1 | MIT | https://github.com/Hopding/fontkit |
| `@tesseract.js-data/eng` | 1.0.0 | MIT | https://github.com/naptha/tessdata |
| `@tesseract.js-data/jpn` | 1.0.0 | MIT | https://github.com/naptha/tessdata |
| `@tesseract.js-data/kor` | 1.0.0 | MIT | https://github.com/naptha/tessdata |
| `dexie` | 4.4.7 | Apache-2.0 | https://github.com/dexie/Dexie.js |
| `lucide-react` | 1.94.0 | ISC | https://github.com/lucide-icons/lucide |
| `pdf-lib` | 1.17.1 | MIT | https://github.com/Hopding/pdf-lib |
| `pdfjs-dist` | 6.5.438 | Apache-2.0 | https://github.com/mozilla/pdf.js |
| `react` / `react-dom` | 18.3.1 | MIT | https://github.com/facebook/react |
| `tesseract.js` | 7.0.0 | Apache-2.0 | https://github.com/naptha/tesseract.js |
| `zustand` | 5.1.0 | MIT | https://github.com/pmndrs/zustand |

## Bundled assets

| Location | Contents | License / notice |
| --- | --- | --- |
| `public/tesseract/worker.min.js`、`core/*.wasm.js` | Tesseract.js worker 与 tesseract.js-core/wasm | Apache-2.0；见 `public/tesseract/LICENSE-tesseract.js.txt`、`LICENSE-tesseract.js-core.txt`、`NOTICE.txt` |
| `public/tesseract/lang/{eng,jpn,kor}.traineddata.gz` | tessdata_best 英语/日语/韩语训练模型（来自 `@tesseract.js-data/*`） | 见 `public/tesseract/LICENSE-tesseract.js.txt` 与上游 tessdata 许可 |
| `public/fonts/NotoSansSC-Regular-subset.ttf` | Noto Sans SC 字体子集（PDF 译文嵌入用） | SIL Open Font License 1.1；见 `public/fonts/OFL-NotoSansSC.txt` |
| `public/pdfjs/cmaps/`、`standard_fonts/`、`wasm/` | PDF.js 字符映射、标准字体与解码/压缩 wasm（JPEG2000/JBIG2/QCMS/QuickJS 等） | Apache-2.0 等；许可文本见 `public/pdfjs/*/LICENSE*` |
| `public/icon/*.png` | 本项目图标 | 同项目 MIT License |

## Development-only tools

`wxt`（MIT）、`vite`（MIT）、`tailwindcss` / `postcss` / `autoprefixer`（MIT）、`typescript`（Apache-2.0）、
`@types/*`（MIT）、`@wxt-dev/module-react`（MIT）、`web-ext`（MPL-2.0）。它们不随扩展运行时代码分发。
完整依赖树与版本锁定见 [`package-lock.json`](./package-lock.json)。

## Upstream services

The extension can send translation / OCR requests to user-configured third-party services (Google Translate, Microsoft
Translator, DeepSeek, OpenAI-compatible Vision endpoints, or a local OCR server). Those services are not part of this
repository and are governed by their own terms and privacy policies. API keys remain in the user's local browser storage.
