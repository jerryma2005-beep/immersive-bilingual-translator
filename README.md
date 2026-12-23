# 沉浸式双语翻译插件

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

本地优先（local-first）、无账号、无遥测的 Manifest V3 浏览器扩展：网页双语对照、PDF 双语阅读器、YouTube 双语字幕与图片/漫画翻译。
基于 **WXT + React 18 + TypeScript + Tailwind CSS** 构建，源代码以 [MIT License](./LICENSE) 开源发布。

> 当前版本 **v0.6.0**。项目最初为个人自用，现已开源；功能与验证记录按阶段整理在 [`docs/`](./docs)。
> 开发约束见 [`AGENTS.md`](./AGENTS.md)；完整分阶段需求为项目内部文档，不随公开仓库发布。

## 安装（普通用户）

1. 前往 [GitHub Releases](../../releases/latest) 下载最新 `immersive-bilingual-translator-0.6.0-chrome.zip` 并解压
   （解压后的目录根层应直接包含 `manifest.json`、`background.js` 与 `assets/`）。
2. 打开 Chrome / Edge：Chrome 进入 `chrome://extensions` 并打开右上角「开发者模式」；Edge 进入 `edge://extensions`
   并打开左侧「开发人员模式」。
3. 点击「加载已解压的扩展程序」（Load unpacked），选择解压后的目录（包含 `manifest.json` 的那一层）。
4. 点击工具栏中的扩展图标 → 打开 Options，配置翻译引擎；Google / Microsoft 可免 Key 使用，DeepSeek 需填写你自己的 API Key。
5. 更新时重新下载 zip 覆盖目录，然后在扩展管理页点击「重新加载」；也可以按[快速开始](#快速开始)从源码构建。

> 本插件目前不以 Chrome Web Store 上架包形式分发，需要以未打包扩展方式手动加载。macOS / Windows / Linux 的 Chrome 与 Edge 均可使用。

## 当前进度：所有阶段（1–6）已完成（v0.6.0）

已经具备：

- WXT + React 18 + TypeScript strict + Tailwind CSS 工程与 Chrome MV3 构建。
- 已配置 `web-ext` 开发运行器，`npm run dev` 会在当前 Chrome（含 Chrome 137+）中用临时 profile 加载扩展并开启热重载。
- 严格分层的目录骨架与类型系统：`Settings` / `PublicSettings` / 强类型消息协议 / 引擎接口契约。
- Background Service Worker：消息路由、配置读写、串行写入、公开配置广播、sender 权限校验。
- Popup：当前页面手动翻译按钮（翻译当前页 / 恢复原文，仅当前页面内存）、三引擎切换、显示模式切换、打开完整设置。
- Options：三引擎配置（Key / Endpoint / Model / Prompt / 并发 / 批量上限）、
  双语样式实时预览、快捷键录制、PDF、YouTube 字幕、图片与漫画（Vision / 本地 OCR）；
  所有修改自动保存到 `chrome.storage.local`。
- Content Script：**不再注入悬浮球或常驻网页 UI**（v0.6.0 起移除）；网页正文只在用户手动开启后按当前页面会话翻译，
  图片与 YouTube 覆盖层仍使用各自隔离的 Shadow DOM。右键网页空白处提供「翻译此页面 / 恢复原文」，
  `Alt+A`、`Alt+W` 保持可用；Popup 提供「翻译当前页」按钮。
- 三引擎真实实现：Google 免费网页接口 / 官方 Cloud Translation v2；Microsoft Edge 免 Key
  `translate/translatetext` / Azure Translator；DeepSeek OpenAI 兼容 BYOK（默认模型
  `deepseek-flash`，官方 API 当前即指向 DeepSeek-V4.1-Flash-1214；也支持 `deepseek-v4-pro` 与旧别名
  `deepseek-v4-flash`）。Options 中每个引擎配置右上角都有真实的「测试连接与延迟」。
  DeepSeek 真实官方 API 翻译已由用户在本机实测可用（v0.2.1，2026-12-20）。
  Google 免费接口（translate.googleapis.com 的免 Key 网页接口）会按出口 IP 限流：若出现 HTTP 429「Sorry...」页面，
  插件会给出可读提示并建议切换网络/代理节点、使用 Google Cloud 官方 API Key，或改用 Microsoft / DeepSeek。
- Background `EngineManager`：IndexedDB（Dexie）翻译缓存、可配置并发队列、429/5xx 指数退避重试、
  `AbortController` 取消、批量字符打包；DeepSeek 使用编号 XML 批量协议，格式异常自动逐段降级，
  25 段等长批量顺序保持验证通过。
- 网页双语翻译：正文识别、`p/h1-h6/li/blockquote/td/figcaption` 与纯文本容器、行内链接保留原样、
  代码/公式/输入框/编辑区过滤；GitHub、X/Twitter、Reddit、Hacker News、Medium、Substack、arXiv
  内置站点特定提取规则；`IntersectionObserver` 视口上下 1 屏懒加载；`MutationObserver` 监听动态内容。
  译文 `<font class="my-immersive-trans">` 紧随原文（列表项/表格单元格内追加），支持
  muted / bar / underline / highlight / blur 主题、自定义颜色字号、双语/仅译文切换。
  **网页翻译默认关闭，由用户在当前页面手动开启（v0.5.0 起）**：每次打开或刷新网页都不发送翻译请求、不显示译文；
  需要时打开浏览器工具栏的 **Popup →「翻译当前页」**（或点「恢复原文」），也可在网页空白处右键「翻译此页面 / 恢复原文」，
  或按 `Alt+A` / `Alt+W`。翻译仅对当前页面本次访问有效，不写入配置，也**不再记录任何网站黑白名单**；
  旧版的 `siteRules` 字段在升级后会被丢弃。
- 网页快捷键：`Alt+A` 切换当前页双语/原文（默认关闭，按下则手动开启），`Alt+W` 强制整页（忽略正文根节点/站点特定排除规则扫描，
  再按一次恢复视口懒加载），按住修饰键（默认 Control）悬停单段翻译
  （按住期间显示临时译文，松开/移出/失焦即清理并取消失效请求；与自动翻译去重、命中 IndexedDB 缓存）。
- **PDF 双语阅读器（阶段 4）**：`entrypoints/pdf-viewer/` 独立阅读页，可通过 Popup「用 PDF 阅读器接管当前页」
  加载在线 PDF（Background `pdf/fetch`，仅 http/https、校验 PDF 魔数、≤50 MB），或直接拖入本地 PDF。
  左右对照视图左侧渲染原始 PDF Canvas，右侧渲染模式 A 生成的原位译文排版 PDF 页面（与左侧同页同版式：
  白色遮罩、自动折行/字号缩放、嵌入字体，不是结构化段落文本流）；左侧滚动驱动右侧同步，点击任一侧文本
  双向高亮定位同一段落；
  原位叠加视图在 Canvas 上方按 BBox 渲染可显隐的译文浮层。
- **PDF 本地排版（模式 A）**：`pdfjs-dist` 提取文本项 transform/字号/宽度/边界框 → 段落合并（行间距、缩进、
  左右分栏 X 坐标聚类）→ 正则/字体特征锁定公式、页眉页脚与纯数字页码 → 三引擎批量翻译（经 Background）→
  `pdf-lib` + `@pdf-lib/fontkit` 白色遮罩、自适应字号/折行、内嵌随扩展打包的 Noto Sans SC 子集字体
  → 下载的 PDF 始终是**纯译文单语原位排版**（不包含原始页面；页数/页面尺寸与原 PDF 相同，保留图片、图表与公式，
  原文文本区在原位置替换为译文）。Options 新增 PDF 分区（本地/服务模式、服务地址）。
- **模式 B（预留）**：PDF 高精度本地排版服务的配置项与 `IPdfLayoutTranslator` 适配层已预留，当前会给出可读提示，
  具体后端协议尚未接入；请使用模式 A。
- **YouTube 双语字幕（阶段 5）**：`entrypoints/youtube-main.content.ts`（`world: "MAIN"`，document_start）读取
  `ytInitialPlayerResponse` / `moviePlayer.getPlayerResponse()` 的全部轨道（区分人工与 `kind=asr` 自动字幕），
  并旁路捕获页面自身 `/api/timedtext`（fetch + XHR）与 `/youtubei/v1/player` 响应，通过 `window.postMessage`
  交给隔离世界；Background 另有仅限 YouTube 官方域名 `/api/timedtext` 的受限代理。监听 `yt-navigate-finish` 等
  事件并在 SPA 切视频时重置状态与取消在途翻译。ASR 自动字幕按时间间隙/标点合并为语义句（人工字幕近距离无标点
  碎片也会合并），经三引擎批量翻译；DeepSeek 使用专属「视频字幕语境」提示词，每次 25 句带 `<p id>` 编号与
  视频标题上下文（XML 严格解析/逐段降级沿用阶段 2）。译文按源文字符权重切分回每条原始 `tStartMs` /
  `dDurationMs`。播放器内 `.html5-video-player` 挂载 Shadow DOM 双语字幕层（原生 CC 用内联样式无损接管），
  支持主副顺序、字号、原/译颜色、半透明背景与鼠标拖拽垂直位置；`.ytp-right-controls` 注入原生风格「译」
  按钮/菜单（开关、轨道切换、重试、下载），菜单打开时阻止 `ytp-autohide` 把菜单一起隐藏。导出支持
  `.srt` / `.vtt` / `.ass`（双语不同颜色）/ `.txt`（可选带时间戳），内容支持双语（原上译下、译上原下）、
  仅译文、仅原文，文件名格式 `标题_语言代码_双语/译文/原文.ext` 并过滤非法字符。Popup 新增 YouTube 字幕卡片
  （开关、状态/进度、格式/内容选择与下载），Options 新增「YouTube 字幕」分区与实时预览。
- **图片与漫画翻译（阶段 6）**：通用入口支持右键图片「翻译此图片」、鼠标悬停 >150×150 图片时右上角半透明「译」按钮；
  Popup 的「图片与漫画」卡片提供「翻译本页图片」与漫画模式开关（v0.6.0 起不再有悬浮球入口）。
  开启漫画模式后自动扫描页面大尺寸图片，按视口上下 50% 懒加载翻译并**预取下一张**，
  MutationObserver/load 防抖重扫；`Alt+I`（可改）切换原图 / 译图对比。远程图片全部由 Background 携带页面 Referer
  拉取为 Base64（≤10 MB、20s、PNG/JPEG/WebP/GIF/BMP 魔数校验），避免 CORS 与 Canvas 污染。
  两条可插拔识别管线：**管线 A** OpenAI Vision 兼容接口（留空字段自动回退 DeepSeek 配置），严格 JSON 数组返回
  `bbox [ymin,xmin,ymax,xmax]` / 原文 / 译文 / 方向 / 颜色；**管线 B** 本地 OCR + 三引擎翻译 —— 内置
  `tesseract.js@7` 离线 offscreen worker（eng/jpn/kor 模型随包，不访问 CDN）或本地 HTTP OCR 后端
  （约定 `POST /ocr` JSON）；DeepSeek 漫画模式自动注入二次元口语/拟声词提示词。Canvas `ImageRenderer` 采样 bbox
  内缘主背景色（白底/深色/彩色）擦除原文，自动判断横/竖排（支持强制横排）、二分最大字号、折行/竖列居中、
  自动对比文字色 + 描边；在 Shadow DOM 覆盖层精准跟随 `<img>`，悬停「原图」按钮临时透视原文，支持关闭与错误/加载状态。
  Popup 新增「图片与漫画」卡片，Options 新增「图片与漫画」分区（管线、Vision 端点/密钥/模型、OCR 来源、语言、本地地址、强制横排）。
- **已知上游变化**：Microsoft 旧 `edge.microsoft.com/translate/auth` JWT 端点已返回 404，
  免 Key 模式改用 `edge.microsoft.com/translate/translatetext`（2026-07 上游移除旧流程）。

所有阶段（1–6）均已实现；阶段 6 的验证与已知边界见 [`docs/VERIFICATION-stage-6.md`](./docs/VERIFICATION-stage-6.md)。

## PDF 使用说明

1. 在 `chrome://extensions` 重新加载 `dist/chrome-mv3`，刷新已打开的扩展页面；
2. 点击扩展图标 →「用 PDF 阅读器接管当前页」（当前标签页是 http/https 页面时自动把 URL 交给阅读器，
   非 PDF 内容会被 Background 拒绝并给出错误提示），或在阅读器中拖入/选择本地 PDF、粘贴在线 PDF 地址；
3. 在工具栏选择「左右对照」或「原位叠加」，点击「翻译 PDF」；完成后点击「下载译文 PDF」。
   下载文件始终是纯译文单语原位排版 PDF（例如 `xxx-译文.pdf`），不包含原始页面；左右对照只在阅读器内用于预览。

内置字体为 `public/fonts/NotoSansSC-Regular-subset.ttf`（Noto Sans SC 静态 400 字重，经 fontTools 预裁剪的
GB2312/拉丁/符号子集），许可见 `public/fonts/OFL-NotoSansSC.txt`。PDF 模块由 `pdfjs-dist`、`pdf-lib`、
`@pdf-lib/fontkit` 提供；PDF.js 的 cmap/标准字体/wasm 资源随扩展打包在 `public/pdfjs/`，不访问远程资源。
扩展页 CSP 显式允许 `'wasm-unsafe-eval'`，用于 PDF.js 内置 JPEG2000/JBIG2/QCMS 的 wasm 编译，不放宽 `'unsafe-eval'`。
当前版本仅支持可选中文本的 PDF（扫描件/图片型 PDF 仍需后续 OCR）；加密 PDF 需要先解除密码。

## YouTube 字幕使用说明

1. **YouTube 双语字幕默认关闭（v0.4.4 起）**：是否需要翻译 YouTube 字幕由你自行选择。在 Options →「YouTube 字幕」、
   Popup 的「YouTube 字幕」卡片，或播放器右下角「译」菜单中打开开关后，插件才会加载字幕并请求翻译；
   关闭时不会发起字幕翻译请求。旧版本升级时 `bilingualSubtitles` 会一次性重置为关闭，之后你的选择会正常保存。
2. 在 Options →「YouTube 字幕」中设置主副字幕顺序、字号、原文/译文颜色、背景遮罩透明度与垂直位置
   （也可以在播放器中直接拖动字幕层，松手后自动保存位置）。
3. 打开已开启字幕翻译的 `youtube.com/watch*`、`youtube.com/shorts*`（以及 `live`）页面。插件会读取当前视频的全部字幕轨道，
   默认优先非目标语言的人工字幕，其次自动生成字幕；可在播放器「译」按钮菜单中切换轨道。
4. 自动字幕（ASR）会按时间间隙与标点合并为完整语义句后送三引擎批量翻译（DeepSeek 专属字幕语境，每批 25 句），
   再按字符比例把译文映射回原始碎片时间轴；翻译与切换视频均支持取消，旧视频结果不会残留。
5. 点击播放器右下角「译」按钮：快捷开关双语字幕、切换人工/自动轨道、选择导出格式与内容并「下载字幕」。
   Popup 中在 YouTube 页面也会显示「YouTube 字幕」卡片，可开关双语字幕、查看进度并下载字幕。
6. 导出格式：`.srt`、`.vtt`、`.ass`（双语两行不同颜色样式）、`.txt`（可勾选带 `[HH:MM:SS]` 时间戳）；
   导出内容：双语（原上译下 / 译上原下）、仅译文、仅原文；文件名自动格式化为
   `[视频标题]_[语言代码]_[双语/译文/原文].[ext]` 并过滤非法字符。双语与仅译文使用目标语言代码，仅原文使用轨道语言代码。
6. 若某个环境下的 YouTube timedtext 返回空内容（如无 PO Token 的自动化环境），插件会给出可读错误并自动
   释放原生 CC / 卸载字幕层；正常浏览器中会同时尝试 Background 受限代理与页面自身带 POT 的 timedtext 旁路捕获。
   真实 YouTube 的自动字幕碎片/人工字幕轨道通常可用；本仓库的 Chrome 冒烟记录见
   [`docs/VERIFICATION-stage-5.md`](./docs/VERIFICATION-stage-5.md)。

## 图片与漫画使用说明

1. 在 Options →「图片与漫画」选择识别管线：**管线 A Vision** 需配置兼容 OpenAI Vision 的 Base URL / Model / API Key
   （三项留空时回退复用 DeepSeek 配置，请确认该模型支持图像输入）；**管线 B** 选择内置离线 Tesseract（勾选 eng/jpn/kor，
   首次加载模型稍慢）或本地 HTTP OCR 服务（`POST {localOcrUrl}/ocr` JSON，返回 `blocks`）。
2. 普通网页图片：鼠标悬停 >150×150 的图片，点击右上角半透明「译」；或右键图片 →「翻译此图片」；
   打开 Popup →「图片与漫画」卡片，点击「翻译本页图片」可批量翻译当前页前 24 张大图。
3. 漫画模式：在 Popup →「图片与漫画」卡片开启「漫画模式」后，页面内大尺寸图片会在进入视口（上下各 50%）时自动翻译，
   并预翻译下一张；滚动到后续页会继续懒加载。 `Alt+I`（Options → 快捷键可改）一键切换原图/译图对比。
4. 翻译完成后覆盖层左上角有「原图」按钮：悬停临时透视原文；右上角「×」关闭覆盖层；出错时显示可读错误 pill 并可重试。
5. 已知边界：Tesseract 对复杂竖排漫画的 OCR 质量取决于训练数据与图像清晰度（复杂排版推荐 Vision 或本地专用 OCR 后端）；
   覆盖层按 `<img>` 渲染盒对齐，`object-fit: contain/cover` 的留白/裁切尚未做 content-box 映射；
   图片翻译结果不持久化缓存（OCR 文本翻译仍命中 EngineManager 缓存）。

## 界面截图

![Google 网页双语翻译实测](./docs/screenshots/web-translation.png)

![Reddit 结构本地 fixture 实测](./docs/screenshots/reddit-rule-local-fixture.png)

![PDF 双语阅读器左右对照实测](./docs/screenshots/pdf-reader-side-by-side.png)

![PDF 纯译文单语原位排版导出渲染实测](./docs/screenshots/pdf-export-translated.png)

![YouTube 双语字幕、控制菜单与导出来源：本地 HTTPS fixture 实测](./docs/screenshots/youtube-subtitles-player.png)

![YouTube 字幕 Options 设置与实时预览](./docs/screenshots/youtube-options.png)

![真实 YouTube 页面：轨道读取与控制按钮注入（Chrome 159 headless smoke）](./docs/screenshots/youtube-real-smoke.png)

![网页信息图翻译覆盖层（本地 HTTPS 跨域 fixture + Vision mock 实测）](./docs/screenshots/image-infographic-translated.png)

![漫画模式自动翻译与下一张预取（本地 fixture 实测）](./docs/screenshots/image-manga-translated.png)

![Options「图片与漫画」设置分区](./docs/screenshots/options-image.png)

Options 截图（阶段 1 界面框架）：[翻译引擎](./docs/screenshots/options-engines.png) ·
[双语样式](./docs/screenshots/options-appearance.png) ·
[快捷键](./docs/screenshots/options-shortcuts.png)

## 快速开始

环境：Node.js >= 22、npm；Chrome / Edge。

```bash
npm install
npm run dev        # 启动 WXT 开发服务器与热重载，自动打开 Chrome
npm run dev:server # 只启动开发服务器（端口 3000），不自动打开浏览器
npm run build      # 生产构建，输出到可见目录 dist/chrome-mv3
npm run typecheck  # TypeScript 严格类型检查
```

> Chrome 137+ 已对正式版移除命令行 `--load-extension`，`web-ext@10.10+` 通过
> `Extensions.loadUnpacked`（配合 `--enable-unsafe-extension-debugging`）加载开发扩展；
> 如遇旧版 web-ext 或特殊环境，也可以直接按下方步骤手动加载 `dist/chrome-mv3`（生产构建）。
> 构建产物已从隐藏的 `.output/` 迁到可见的 `dist/`，Chrome 文件选择器里可以直接找到。

> **重要：手动加载请选 `dist/chrome-mv3`（没有 `-dev`）。**
> `dist/chrome-mv3-dev` 是 WXT 的热更新构建，页面里包含连接 `ws://localhost:3000`
> 的 HMR 客户端；它只能在 `npm run dev` 的进程仍在运行时使用。如果手动加载了
> `-dev` 目录，或看到 `WebSocket connection to 'ws://localhost:3000/' failed / ERR_CONNECTION_REFUSED`，
> 说明热更新服务没有运行：请改用 `npm run dev`（自动打开 Chrome），或运行
> `npm run dev:server` 后在 `chrome://extensions` 点击该扩展的「重新加载」。

手动加载扩展：打开 `chrome://extensions` → 开启「开发者模式」→「加载已解压的扩展程序」→
选择项目目录下的 **`dist/chrome-mv3`**（生产构建）。运行 `npm run dev` 时会生成
**`dist/chrome-mv3-dev`**（开发模式，仅供正在运行的 WXT dev server 使用）；
日常开发直接让 `npm run dev` 自动打开 Chrome 即可，不需要手动加载 `-dev` 目录。

也可以直接点击扩展图标打开 Popup；右键图标或在 Popup 底部点击「完整设置」打开 Options。

## 目录

```text
entrypoints/          # background / content / popup / options
src/
  background/         # 消息路由与设置服务（阶段 1）
  components/         # 共享 UI 与 Options / Content 子组件
  config/             # 默认设置、引擎元信息、语言列表
  core/               # engines / dom / pdf / youtube / image / cache（按阶段实现）
  store/              # Zustand：Options 私有设置、前台公开设置
  types/              # 纯类型与协议
  utils/              # messaging、storage、site、shortcut、merge 等
docs/ARCHITECTURE.md  # 完整目录设计、数据流、权限与分层说明
scripts/              # 图标生成脚本等开发辅助
```

完整设计见 [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)。

## 数据与权限

- 申请 `storage`、`activeTab`、`contextMenus`（右键「翻译此图片」）与 `offscreen`（本地 Tesseract OCR 文档），以及
  `host_permissions: ["<all_urls>"]`（网页注入与 Background 图片/翻译代理所需）；未申请 `tabs`、`downloads`。
- 配置（包含用户自行填写的 API Key）只保存在本机 `chrome.storage.local`。
- Content Script 只能通过消息拿到 `PublicSettings`；完整设置的读取/写入会校验 sender 必须是扩展页面。
- 翻译 API 请求全部由 Background 发起；Content Script / Popup / Options 不直接 fetch 外部翻译服务。
  `youtube/timedtext` 同样仅由 Background 代理：只接受 YouTube 页面调用与 `https://*.youtube.com/api/timedtext`
  （拒绝凭据 URL/重定向、20 秒超时、4 MB 上限）；页面自身的 timedtext 请求只由 MAIN world 旁路读取响应副本，
  不发起任何额外网络请求，也不接触密钥。
- 图片/漫画的远程图片与 Vision/本地 OCR 请求均由 Background 发起；`image/translate` 只接受网页 Content Script，
  图片仅 PNG/JPEG/WebP/GIF/BMP 魔数（10 MB/20 秒上限），`blob:`/`data:` 由 Content 侧本地转换；Vision/OCR 密钥只留在
  `chrome.storage.local` 的私有设置，Content Script 的 `PublicSettings.image` 仅包含 `mangaMode` 与 `forceHorizontal`。
  内置 Tesseract 仅在 Chrome offscreen 文档中离线运行（worker/core/lang 全部来自扩展包内 `public/tesseract`，不访问 CDN）。
- 翻译缓存保存在本地 IndexedDB（数据库 `myImmersiveTranslate`），只存源文本与译文，不存密钥。

## 说明

- `npm install` 的 `postinstall` 会运行 `wxt prepare` 生成 `.wxt/` 类型；如果首次安装时尚未创建 entrypoints，
  先拉取完整仓库再安装即可。
- 包管理器缓存目录权限异常时，可给 npm 指定一个可写的缓存目录，例如
  `npm install --cache /tmp/it-npm-cache`（只影响本机安装，不影响仓库）。

## 建设者 / 致谢

- **项目发起与维护**：[jerryma2005-beep](https://github.com/jerryma2005-beep)
- **AI 协作开发**：[DeepSeek](https://www.deepseek.com/) —— 本项目在 DeepSeek Harness 协助下完成需求梳理、编码、测试、发布与文档撰写。

> 说明：GitHub 仓库的 Contributors（贡献者）列表由提交记录自动统计，只有实际用 GitHub 账号提交过的账号会出现；DeepSeek 作为 AI 协作工具在此署名致谢，而不是一个 GitHub 贡献者账号。

## 许可证与致谢

- 本项目源代码以 [MIT License](./LICENSE) 发布。
- 使用的开源依赖、内置字体、PDF.js 与 Tesseract 资源及其许可证见 [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)；
  原始许可文本保留在 `public/fonts`、`public/pdfjs` 与 `public/tesseract`。
- 安全问题请按 [`SECURITY.md`](./SECURITY.md) 私下报告，不要在公开 issue 中粘贴 API Key 或敏感日志。
