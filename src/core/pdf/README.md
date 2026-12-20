# PDF 模块（阶段 4，已实现）

## 契约

`src/types/pdf.ts` 定义 `PdfDocumentModel / PdfPageModel / PdfParagraph / PdfRect / PdfTaskProgress`、
`PdfTranslateOptions` 与 `IPdfLayoutTranslator`。`TranslateOptions` 仍在 `src/types/translation.ts`，
三引擎统一通过 Background `translation/translate` 调用。

## 模块拆分

- `pdfjs.ts`：配置 PDF.js worker（Vite `?url`）与本地 cmaps/standard_fonts/wasm 资源，返回 `OpenedPdfDocument`。
- `extract-lines.ts`：将 `getTextContent()` 的文本项按 viewport 矩阵转换为页面坐标，按基线与水平间隙聚成文本行。
- `line-rules.ts`：公式（字体特征 + 数学符号/运算符密度）、页码/纯数字编号、页眉页脚（边带 + 跨页重复）锁定。
- `paragraph-geometry.ts`：行文本拼接（含英文断词）、BBox 并集、中位字号/间距、百分位坐标。
- `paragraphs.ts`：扫描中部空白带识别左右分栏、按行间距/缩进/字号/项目符号合并段落，输出按阅读顺序排列的
  `PdfParagraph`（heading / paragraph / list / formula）。
- `document-model.ts`：`extractPdfModel(PDFDocumentProxy)` 遍历页并产出 `PdfDocumentModel`。
- `translate-paragraphs.ts`：过滤 `locked` 段落，20 段/批调用 Background；支持 `AbortSignal` → `translation/cancel`，
  检查返回数量并回报进度。
- `text-layout.ts`：字体子集缺字替换、词/CJK 折行、在段落 BBox 内自适应字号（4–24pt，极端超长才省略）、
  单行保持原字号；`composeTocLine` 把目录译文标题与原始点线/页码重新组合。
- `font.ts`：从扩展包 `public/fonts/NotoSansSC-Regular-subset.ttf` 读取内置中文字体子集。
- `export-pdf.ts`：`buildTranslatedPdf`（白色遮罩 + 写译文）与 `exportLocalPdf`，导出**纯译文单语原位排版 PDF**，
  不包含原始页面/左右对照页。使用 `pdf-lib` + `@pdf-lib/fontkit`，不修改原文件。
  - 字体子集由 fontTools 预裁剪为 GB2312 + 拉丁/希腊/常用符号；pdf-lib 的二次 subset 在此 Noto Sans SC
    静态实例上会丢字形（已用渲染验证），因此以 `subset: false` 完整嵌入这份已裁剪字体。并显式关闭
    `liga/clig/calt/ccmp/locl/kern` shaping，避免数字被替换为全角字形或 ToUnicode 错映射。输出 PDF 约 1.5 MB（示例）/6.9 MB（25 页 Apple 白皮书）。
- `hit-test.ts`：PDF 页面坐标 → 最小命中段落 BBox，供左右双向定位。
- `local-translator.ts`：模式 A 的 `IPdfLayoutTranslator` 端到端门面（open → extract → translate → export）。
- `service-translator.ts`：模式 B 适配层预留（配置 `localServiceUrl`，抛出可读 `NOT_IMPLEMENTED`，不伪造成功）。
- `create-translator.ts`：按 `settings.pdf.layoutMode` 选择 local/service。

## 已知边界

- 仅处理可选文本 PDF；扫描件、图片文字需后续 OCR；加密 PDF 需先解除保护。
- 当前坐标变换按标准未旋转页面设计；旋转页面/复杂多栏（三栏以上）/表格跨栏可能重排不完美，
  公式通过锁定保持原样。`line-rules.ts` 的字体特征依赖 PDF.js `fontFamily`，实际多数 PDF 使用
  字号/缩进/空白带/数学符号组合规则。
- 模式 B 只预留设置与契约，具体本地服务的 REST 协议与 Background 代理尚未接入。
- 单语原位导出使用白底遮罩，不采样复杂背景色；被遮罩的原始文本对象仍留在 PDF 底层（视觉上只显示译文），
  保留原图片、图表与公式。这属于“单语原位排版”而非重新生成原生 PDF 文本对象。

## 验证

`docs/VERIFICATION-stage-4.md`：Chrome 159 临时 profile（headless）+ 本地 OpenAI 兼容 mock，52 项断言通过
（双栏/公式/页眉页脚、目录/标签排版、翻译、视图联动、原位叠加、纯译文导出、缓存命中、`pdf/fetch` 拒绝、本地拖入、Popup 入口），
并对导出 PDF 做了渲染级检查；另用 Apple Studio Display XDR 白皮书（25 页）做真实 PDF 回归。
