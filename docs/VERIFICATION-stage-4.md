# 阶段 4 PDF 双语阅读与本地排版验证记录（2026-12-20）

## 构建与静态检查

- `npm run typecheck`：通过（TypeScript strict）
- `npm run build`：通过，WXT 输出 `dist/chrome-mv3`；含 `pdf-viewer.html`、PDF.js worker 资源、
  `public/pdfjs/{cmaps,standard_fonts,wasm}` 与内置字体 `public/fonts/NotoSansSC-Regular-subset.ttf`。
- 所有新增源文件均 < 300 行（新增最大文件约 240 行）；无 `any` / `@ts-ignore`。
- 新增依赖：`pdfjs-dist@6.5.438`、`pdf-lib@1.17.1`、`@pdf-lib/fontkit@1.1.1`（按阶段 4 需求）。

## 环境

- 真实已安装 Google Chrome **159.0.8154.113**，`--headless=new --no-sandbox`，全新临时 profile；
  通过 CDP `Extensions.loadUnpacked` 加载 `dist/chrome-mv3`，未使用日常浏览器 profile。
- 本地 HTTP fixture：2 页 Letter（612×792pt）可选文本 PDF。
  - 第 1 页：页眉 + 页码、24pt 标题、两个正文段落（含首行缩进/多行）、一行公式 `E = m * c^2 + F(x)`、
    一个项目符号列表项；
  - 第 2 页：页眉 + 页码、左右双栏各两段（同基线两栏文本用于验证按水平间隙拆行与 X 坐标聚类）。
- 本地 OpenAI 兼容 mock（仅测试假 Key，非用户真实 Key）：DeepSeek XML 批量协议，译文为 `译：<原文>`；
  通过扩展 Options 页面 `settings/update` 写入配置（`engine=deepseek`、`baseUrl=127.0.0.1` 等）。
- 自动化 52 项断言全部通过，页面全程无未捕获异常 / console error，mock 无协议错误。
- **CSP/真实 PDF 回归（应用户反馈）**：打开用户提供的 Apple Studio Display XDR 白皮书
  `https://www.apple.com.cn/studio-display-xdr/pdf/Studio_Display_XDR_Technology_Overview_White_Paper.pdf`
  （经 Background `pdf/fetch`，25 页、约 5.3 MB）在 Chrome 159 中成功加载并渲染第 1 页，无页面异常/console error；
  扩展页面内直接 `WebAssembly.compile` 返回 `wasm-compile-ok`。`manifest.json` 已显式设置
  `content_security_policy.extension_pages = "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"`，
  仅放开 PDF.js 内置 wasm 编译（非 `'unsafe-eval'`），修复此前 `CompileError: ... CSP ... 'wasm-eval'/'unsafe-eval'` 警告。

## 结果

### 1. Options PDF 设置与 Popup 入口

- Options 新增 PDF 分区：本地排版（模式 A）/本地高精度服务（模式 B · 预留）单选、本地服务地址输入框
  （默认 `http://127.0.0.1:7860`）；说明文字明确「下载始终为纯译文单语原位排版 PDF，不含原始页面/双页对照」。
- 已移除「导出排版」的两种模式选择与 `pdf.exportMode` 配置；本地/服务模式通过 UI 保存并回读 `settings/get` 验证。
- Popup 显示「PDF 双语阅读器」入口；当前标签页为 http/https 时按钮为「用 PDF 阅读器接管当前页」，
  点击会打开 `pdf-viewer.html?url=<当前 URL>`（代码路径已接 `browser.tabs.create`）。

### 2. PDF 阅读器：加载与提取

- 阅读器通过 `pdf-viewer.html?url=http://127.0.0.1:<port>/sample.pdf` 打开，经 Background `pdf/fetch`
  获取并 base64 返回 PDF；PDF.js worker 正常渲染原始页面到左栏 Canvas（第一页 856×1108 backing store，后续页面按需渲染）。
- 加载完成时左栏显示 2 页原始 PDF，右栏显示「原位译文将显示在这里」占位；界面没有「结构化译文」流和
  「双语 / 仅译文」结构化切换按钮，栏目标题为「原位译文排版 · 保留原版式 · 与左侧逐页对照」。
- 提取出 **2 页 9 段**：`heading,paragraph,paragraph,formula,list,paragraph,paragraph,paragraph,paragraph`。
  第 1 页标题/两段/公式/列表顺序正确；第 2 页按「左栏第 1 段 → 左栏第 2 段 → 右栏第 1 段 → 右栏第 2 段」合并。
- 通过 mock 请求文本顺序 + 叠加浮层 ID/文本验证段落内容与顺序：
  8 段可译文本依次为标题、P1 两段、列表、第 2 页左栏两段、右栏两段；公式
  `E = m * c^2 + F(x)`、页眉、页码均未进入翻译请求，公式保持原样。
- 覆盖了同基线水平间隙拆行、左右栏 X 坐标聚类、首行缩进断段、行间距断段、字号识标题、数学符号锁定等规则。

### 3. 翻译与阅读交互（右栏为原位译文排版）

- 点击「翻译 PDF」：经 Background `translation/translate` 批量发送 **1 次请求、8 段**；
  随后 `useTranslatedPreview` 用模式 A 的 `buildTranslatedPdf`（白色遮罩 + 字体嵌入 + 自适应折行/字号）
  生成单语原位译文 PDF，再由 PDF.js 在右栏渲染 **2 页** 与左侧同尺寸的译文页面。
- `canvas.toDataURL()` 左右对比：右栏第 1 页与左栏第 1 页 Canvas 尺寸一致但像素内容不同，
  确认右栏显示的是按原版式生成的译文页面而非原文副本。
- 「原位叠加」视图：Canvas 上方按 BBox 渲染 **8 个** `data-pdf-overlay-paragraph` 译文浮层，文本均为译文；
  浮层 ID 顺序为 `p-1-0,p-1-1,p-1-2,p-1-4,p-2-0,p-2-1,p-2-2,p-2-3`，公式被锁定不出现；
  「隐藏译文」后浮层数变 0 且按钮切为「显示译文」，再次点击恢复 8 个；可切回左右对照。
- 点击右侧原位译文页面第 2 页的右栏段落位置（真实 CDP 鼠标事件）：左右两侧同样高亮 `p-2-2`，
  左右滚动位置保持同步（约 543/545px，差异来自左右栏 1px 边框宽度）。
- 点击左侧原文第 2 页左栏第 2 段位置（真实 CDP 鼠标事件）：右侧原位译文页面同步高亮 `p-2-1`，
  左右栏同时滚动到该方法段落 BBox 中心（约 591/593px），滚动差异在 3px 内。
- 左侧滚动到页首/页底：右侧原位译文页跟随滚到页首/页底（按滚动比例同步，1px 栏宽差下位置误差 ≤3px）。
  右侧页面本身也可点击命中段落；左侧滚动是同步驱动的来源，避免双向滚动事件回环。
- 工具栏「下载译文 PDF」在翻译完成后启用；「重新翻译」可重新请求并刷新右栏原位译文页面。

### 4. 模式 A 导出（纯译文单语原位 PDF）

- 下载始终导出 `stage4-sample-译文.pdf`（不再生成/提供 `-左原右译.pdf` 或 1224pt 横向双页文件）：
  - `pdf-lib` 解析：2 页、每页 **612×792pt**（与原 PDF 页面尺寸一致，不是 2× 宽的双页）；
  - PDF.js 文本提取：8 段 `译：` 译文，公式文本原样保留，整页是单语原位译文版式；
  - 文本提取回归：包含连续数字 `2304`，不再出现希腊扩展字符（旧字体的 ToUnicode 错映射）或数字之间的异常空格；
  - 输出约 1.5 MB（内置子集字体完整嵌入）。
- 页面重载后再次点击「翻译 PDF」命中 EngineManager IndexedDB 缓存，mock 请求数保持 1（不重复计费），
  右栏仍会重新生成原位译文页面预览。
- **渲染级检查**：用 Node 侧 PDF.js + `@napi-rs/canvas` 把导出第 1 页渲染 PNG 并人工查看，
  标题/正文/列表中文与拉丁字母完整，原段落被白色遮罩覆盖、译文在 BBox 内自适应折行，未溢出邻栏/图片区域；
  单行标题保持原 24pt 字号（不再被不必要的缩放），数字 `2304` 间距正常。
  截图：[PDF 阅读器左右对照（右侧原位译文排版）](./screenshots/pdf-reader-side-by-side.png)、
  [单语导出渲染检查](./screenshots/pdf-export-translated.png)。
  - 过程中发现 `pdf-lib` 的 `embedFont(..., { subset: true })` 会对该 Noto Sans SC 静态实例丢失部分字母字形；
    改为 `subset:false` 直接嵌入扩展自带的 fontTools 预裁剪子集字体后验证正常。
  - 进一步关闭 `liga/clig/calt/ccmp/locl/kern` shaping：此前该字体的 `locl` 会把数字替换为全角字形，
    造成数字间距异常且复制文本被映射成希腊扩展字符；修复后渲染与文本提取均正常。

### 5. 模式 B 预留与安全边界

- 切换 `layoutMode=service` 后点击翻译：不发送翻译请求，页面显示可读提示「本地高精度排版服务（http://127.0.0.1:7860）
  的适配层已预留，具体后端协议尚未接入；请先在 Options → PDF 中选择『本地排版』」。
- `pdf/fetch` Background 接口：
  - 返回 HTML 的 URL 被拒绝（`INVALID_PAYLOAD`，提示不是 PDF）；
  - `file:///etc/passwd` 被拒绝（仅 http/https）；
  - 仅扩展页面可调用（router 的 `assertTrustedExtensionPage`）；响应校验 `%PDF-` 魔数，限制 50 MB/30 秒。
- 本地拖入：空阅读器中用带 `File` 的 `DataTransfer` 合成 drop 事件，成功加载 `local-sample.pdf`、左栏显示 2 页原始页面并出现右栏占位（未走网络取件）。

### 6. 用户下载文件复盘与 Apple 白皮书回归（2026-12-20 后续优化）

- 用户反馈下载的 `Studio_Display_XDR_Technology_Overview_White_Paper-左原右译.pdf`（25 页、约 108 MB）：
  原因是默认导出为左原右译双页，包含完整原始页面；且经逐页渲染发现以下排版问题：
  - 目录（第 2 页）多行被合并成一个段落，点线与页码错乱；
  - 第 6 页图示标注 `Mini-LED / Cover glass / backlight`、`Quantum dot-based / LCD panel / optical film stack`
    被错误合并成别的段落，文字位置重叠；
  - 第 10 页正文最后一行（页面底部）被误判为页眉页脚，未翻译；
  - 数字被错误加空格（如 `2 5 °C`、`1 0 0 0`），复制文本时数字映射为希腊扩展字符；
  - 108 MB 主要来自双页导出重复嵌入原始/译文页面与图片。
- 修复（本轮）：
  - 下载文件改为纯译文单语原位 PDF（移除双页导出代码/配置/UI）；
  - 目录行识别为 `kind='toc'`，只翻译标题并保存原始页码，导出时按原 BBox 重建「标题 + 点线 + 页码」；
  - 段落合并新增水平不重叠/大幅左移断段规则，图示标签各自锁定原位置；
  - 页眉页脚的单页边带判定增加字号条件（必须小于正文 0.88 倍），不再吞掉页面底缘正文；
  - 字体 shaping 关闭 `locl` 等特性，修复数字间距与文本提取。
- 真实 PDF 回归（Node 纯模块 + Apple 原始 25 页白皮书）：
  - 逐页核对：每页 `原始行数 - 锁定页眉/页码行 = 段落行数` 全部一致（如第 10 页恢复到 38 行/8 段）；
  - 第 2 页识别 18 个 `toc` 条目，标题/页码拆分正确；第 6 页图示 6 个标签分别为独立段落并保留原坐标；
  - 第 10 页最后一段包含完整结尾 `…which manufacturer’s display a customer is viewing.`。
- 真实 Apple PDF（通过本地 HTTP + Background `pdf/fetch`）在 Chrome 159 中跑 mock 翻译端到端：
  - 25 页、418 段 → 25 页纯译文 PDF，页面 612×792pt，大小 **6.88 MB**（旧双页文件 108 MB）；
  - 渲染第 2/6/10 页 PNG：目录逐行点线对齐、图示标签位置正确、中文/拉丁字形正常、图片保持不变；
  - 页面无异常/console error；wasm 编译经 CSP 放行（见上）。

## 已知边界与未做项

- 翻译链路本轮使用本地 OpenAI 兼容 mock；真实 DeepSeek 官方 API 已由用户此前本机实测确认可用。
- 模式 B 只完成配置、`IPdfLayoutTranslator` 契约实现与错误提示；PDFMathTranslate / BabelDOC 具体 REST 协议、
  二进制/Key 的 Background 转发尚未接入（按阶段需求“预留接口适配层”）。
- 仅支持可选文本 PDF；扫描件/图片型 PDF 需阶段 6 OCR/视觉管线；加密 PDF 需先解除密码。
- 当前坐标/重排按未旋转标准页面验证；旋转页面、三栏以上或跨栏表格属于已知边界。公式/页眉页脚/页码通过锁定保持原样。
- 单语原位导出使用白色遮罩，不采样复杂背景色；被遮罩的原始文本对象仍留在 PDF 底层（视觉上是纯译文），图片/公式/版式保留。
