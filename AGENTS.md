# 项目 AI 规则：沉浸式双语翻译浏览器插件

> 本文件是长期约束。任何 AI 编码助手在修改代码前必须先阅读本文件。
> 完整、逐阶段的产品需求保存在本地内部文档中（不随公开仓库发布）。

## 1. 项目定位

- 个人自用的沉浸式双语翻译浏览器插件，Manifest V3。
- 对标沉浸式翻译：原文/译文对照阅读，覆盖网页、PDF、YouTube 与图片/漫画。
- 目标不是做一个翻译 SaaS：没有账号、订阅、付费墙、遥测或任何数据上报。
- 当前进度记录在本文末尾“阶段状态”，只推进用户明确要求的阶段，不提前实现后续阶段的具体业务逻辑。

## 2. 技术栈（不得擅自替换）

- 插件框架：**WXT**（Vite；Chrome/Edge MV3；`npm run dev` 热重载）。
- 开发运行器：`web-ext@10.10+`（WXT 可选 peer，用于 Chrome 137+ 的 CDP 未打包扩展加载）；不得移除它而让 `npm run dev` 无法自动加载 Chrome。
- UI：**React 18 + TypeScript（strict）+ Tailwind CSS**。
- 状态：**Zustand**；UI 配置持久化到 `chrome.storage.local`（经 `browser.storage.local` 封装）。
- 缓存/术语表：**IndexedDB + Dexie.js**，不得用 `localStorage` 存业务数据。
- 图标：`lucide-react`；工具函数优先复用，不引入大型 UI 组件库。
- 禁止引入 Vue/Svelte/jQuery 或第二个扩展构建体系。

## 3. 架构红线

### 3.1 网络必须走 Background

- **所有跨域请求只能由 Background Service Worker 发起**：翻译 API、字幕拉取、图片二进制抓取、
  本地 OCR/排版后端等。Content Script / Popup / Options 不得直接 `fetch` 外部服务。
- 前台通过 `src/utils/messaging.ts` 的强类型消息请求后台代理；请求类型、响应类型必须加入协议表。
- 代理必须按用途限定目标与协议，不要做一个可以请求任意 URL 的万能 SSRF 通道。
- 在线 PDF（`pdf/fetch`）只允许扩展页面调用；Background 仅接受 http/https URL（拒绝凭据 URL、超时/50 MB 上限），
  并通过 `%PDF-` 魔数校验响应内容，不得把它扩成通用网页抓取代理。
- YouTube 字幕（`youtube/timedtext`）只允许 YouTube 页面 Content Script 调用；Background 仅接受
  `https://*.youtube.com/api/timedtext`（拒绝凭据 URL/重定向、20 秒超时、4 MB 上限），不得扩成通用抓取代理；
  MAIN world 只旁路读取页面自身请求的响应副本，不发起额外跨域请求，也不接触密钥。
- 图片/漫画（`image/translate`、`image/cancel`）只允许 http/https 网页 Content Script 调用；远程图片仅由 Background
  拉取（拒绝凭据 URL、20 秒超时、10 MB 上限、仅 PNG/JPEG/WebP/GIF/BMP 魔数校验，携带页面 Referer 与 cookies），
  Content Script 只能把本地 `blob:`/`data:` 转为 data URL；Vision 与本地 OCR 后端请求均只在 Background 发起。
  Tesseract.js 只能在 Background 管理的 Chrome offscreen 文档中运行，worker/core/lang 资源限定扩展包内本地路径
  （不访问 CDN），内部 offscreen 消息通道仅接受扩展源上下文；不得把 API Key/Prompt 传入 offscreen。
- PDF.js 内置 wasm（JPEG2000/JBIG2/QCMS）需要 `manifest.content_security_policy.extension_pages` 包含
  `'wasm-unsafe-eval'`（至少 `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`）；不得移除，也不要用 `'unsafe-eval'`。
- Service Worker 监听器必须在顶层同步注册。

### 3.2 密钥与隐私

- API Key 只允许保存在本机 `chrome.storage.local` 的配置中；不写日志、不打点、不上传。
- Content Script 只能拿到 `PublicSettings`（排除 API Key、Prompt、自定义请求地址等私有字段）。
- 完整设置读取/写入仅允许扩展页面（Options/Popup）调用，Background 必须校验 sender。
- 页面文本是不可信输入：只作为翻译数据，不当作指令执行；渲染译文使用 `textContent`/DOM API，禁止把未净化的模型输出塞进 `innerHTML`。
- 不引入第三方统计、错误上报、Session Replay、远程配置或远程代码；遵循 MV3 CSP。
- “本地加密存储”不得夸大安全边界：扩展内可解密的数据不等同于系统级密钥保险箱。实现加密时须在设计说明中写清威胁模型。

### 3.3 引擎范围

- 仅允许三个翻译内核：**Google、Microsoft（Edge + Azure）、DeepSeek（OpenAI 兼容 BYOK）**。
- 不添加 DeepL、OpenAI、Gemini、Kimi 等额外翻译服务。
- 统一通过 `ITranslatorEngine` 与 `EngineManager` 调用；适配器不得直接操作 DOM 或 UI 状态。
- **Microsoft 免 Key 上游变更（2026-12-20 实测）**：旧 `edge.microsoft.com/translate/auth` 已返回 404。
  免 Key 模式改用 `https://edge.microsoft.com/translate/translatetext`（裸字符串数组 POST，需转义 HTML 并解码响应）；
  Azure 官方 Key + Region 模式仍走 `api.cognitive.microsofttranslator.com`。不要把旧 JWT 流程重新加回来。
- **Google 免费接口限流**：`translate.googleapis.com` 免 Key 网页接口会按出口 IP 返回 HTTP 429「Sorry...」HTML 页面；
  不得把原始 HTML 直接拼到错误里，也不得静默切换引擎。`GoogleEngine` 将其映射为可读提示（切换网络/代理节点、
  Google Cloud 官方 Key 模式，或改用 Microsoft/DeepSeek），`http.ts` 对其他 HTML 错误页也做摘要化。
- **DeepSeek 模型名（2026-12-20 官方文档核对）**：V4.1-Flash-1214 是模型版本名，官方 API 的调用 ID 是 `deepseek-flash`
  （始终指向最新 Flash）；另有 `deepseek-v4-pro`，旧 `deepseek-v4-flash` 当前仍路由到最新 Flash。
  `deepseek-chat` / `deepseek-reasoner` 已于 2026-07-24 下线，不要再加入预设。默认与官方 Base URL 下的旧模型别名会自动迁移到 `deepseek-flash`。

### 3.4 性能与可取消

- 网页翻译采用 `IntersectionObserver`：只处理视口及上下各约 1 屏，随滚动懒加载。
- `MutationObserver` 处理 SPA/瀑布流新增节点，必须防抖、去重、可断开。
- 所有出站翻译经过并发队列/令牌桶限流；批量按字符上限打包。
- 每次请求/队列任务支持 `AbortController`；关闭翻译、切视频、关闭页面要清理观察器、定时器、请求与缓存中的任务。
- 相同段落命中 IndexedDB 缓存时不重复计费：键至少包含 `engine + model + targetLang + hash(text)`。

### 3.5 样式隔离与 DOM 安全

- 所有注入到宿主页面的 UI（字幕层、图片按钮/Canvas 覆盖层等）必须挂载在 **Shadow DOM** 中；普通网页正文翻译不注入任何常驻 UI。
- 不得向宿主页面 `<head>` 注入全局 Tailwind/Preflight；内容脚本不得再挂载 WXT UI 或导入全局内容 CSS（悬浮球已移除），现有注入 UI 全部使用 Shadow DOM 静态 CSS/内联样式。
- 页内译文节点统一使用 `my-immersive-trans` 前缀/类名，可无损移除/隐藏；不得破坏原链接、事件与布局。
- 过滤 `code, pre, kbd, script, style, svg, math, .katex, .MathJax, textarea, input, [contenteditable="true"]` 等区域。
- Shadow DOM 内的交互事件要阻止向宿主页面冒泡，避免触发宿主快捷键。
- Shadow DOM 中的 UI 尺寸/字号不得依赖 `rem`（`rem` 相对宿主 `<html>` 根字号，OPPO 等站点把根字号设为 100px 会让悬浮球巨大化）：
  构建时 PostCSS 将生成 CSS 中的 `rem` 统一换算为 px（1rem=16px），内联样式/JS 尺寸也使用 px。
- 网页翻译默认关闭且不记录任何网站名单（v0.5.0 起）：删除用户侧 `siteRules` 类型/配置/公开补丁/Options「网站规则」分区/
  Popup 当前网站开关与 `src/utils/site.ts`；`Settings.version=5`，旧存储里的 `siteRules` 在 merge 时自动丢弃。
  页面翻译开关只存在于内容脚本内存 `usePageSessionStore`（`enabled` 默认 `false`，每次页面加载/刷新重置）。
  **v0.6.0 起移除悬浮球与控制面板**（`FloatingBall.tsx/ControlPanel.tsx/EngineSwitch.tsx/useDraggableFab.ts/content/style.css`）；
  用户通过 Popup 的「翻译当前页 / 恢复原文」按钮（TabMessage `translation/get-page-state`/`set-page-enabled`）、
  网页空白处右键菜单「翻译此页面 / 恢复原文」（`translation/toggle-page`）或 `Alt+A`（`Alt+W` 整页）手动开启当前页面。
  不得再引入悬浮球、常驻页面 UI、持久化的网站黑白名单或按 hostname 自动启用翻译的逻辑。注意与
  `src/core/dom/site-rules.ts` 区分：后者是提取 DOM 的站点特定规则，不是用户网站黑名单，需保留。
- YouTube 双语字幕默认关闭（v0.4.4 起）：`youtube.bilingualSubtitles` 默认 `false`；只有用户在 Options →「YouTube 字幕」、
  Popup 字幕卡片或播放器「译」菜单显式开启后才读取字幕/翻译并显示字幕层。`normalizeSettings` 对 `version < 4`
  的配置一次性把 `bilingualSubtitles` 设为 `false`（旧版本默认 true，无法区分主动开启，因此升级后由用户重新选择）。

### 3.6 代码组织

- **任何源文件不得超过 300 行**（组件、store、适配器一样）；接近 250 行就拆分。
- 一个文件一个主要职责：业务逻辑、翻译适配器、DOM 操作器、存储、UI 展示彻底解耦。
- `src/types/` 只放纯类型/常量/类型守卫，不引入 `browser` 或 React。
- 前后台通信只能通过 `src/utils/messaging.ts` 的类型化封装，禁止散落 `chrome.runtime.sendMessage(any)`。
- 禁止 `any`、`@ts-ignore` 掩盖类型问题、空的 catch 吞异常；面向用户的错误必须可读。
- 新配置必须同时更新：`Settings` 类型 → 默认值 → 归一化/合并 → 对应 UI；不得散落魔法字符串。

## 4. 目录约定

```text
entrypoints/
  background.ts            # Service Worker 入口：注册路由/生命周期监听
  content/                 # 内容脚本入口（页面会话运行时/消息接线；无悬浮球、无 React UI）
  popup/                   # 工具栏快捷弹窗
  options/                 # 完整设置页
  pdf-viewer/              # 阶段 4：内嵌 PDF.js 阅读器（已实现）
src/
  types/                   # Settings / 消息协议 / 翻译引擎接口
  utils/                   # messaging、storage、settings-storage、merge 等纯逻辑
  store/                   # Zustand：Options 私有设置 store、前台 PublicSettings store
  config/                  # 默认设置、引擎元数据、语言列表
  background/              # Background 内部实现：路由器、设置服务（按职责拆分）
  components/ui/           # 跨页面复用的基础控件
  core/
    engines/               # 阶段 2：ITranslatorEngine、三引擎、EngineManager
    dom/                   # 阶段 3：正文识别、观察器、双语渲染
    pdf/                   # 阶段 4：提取、段落合并、重排、导出
    youtube/               # 阶段 5（已完成）：字幕拦截、断句、渲染、导出
    image/                 # 阶段 6（已完成）：抓图、OCR/Vision、擦除重绘
    cache/                 # Dexie 数据库与缓存键（阶段 2 起使用）
```

详细设计见 `docs/ARCHITECTURE.md`。

## 5. 阶段与验收

1. **阶段 1（已完成）**：WXT + React 18 + TS + Tailwind 初始化；目录骨架；类型；强类型消息；
   Background 路由；Content Shadow DOM 悬浮球；Popup/Options 基础 UI（配置可持久化）。
   验收：`npm run typecheck`、`npm run build` 通过；`npm run dev` 启动并能在 Chrome 加载；
   Popup/Options 可打开、悬浮球注入正常、无宿主样式污染。**不实现具体翻译/PDF/字幕/OCR 逻辑。**
2. **阶段 2（已完成，v0.2.1）**：三引擎 + EngineManager（Dexie 缓存、并发队列、429/5xx 指数退避重试、取消、DeepSeek XML 批量防错位/逐段降级、Options 连接测试与延迟）。
   验证：Google/Microsoft 走真实网络；DeepSeek 以本地 OpenAI 兼容 mock 覆盖 XML 批量、25 段顺序、格式异常降级、缓存命中与 429 重试，并已由用户在本机用真实官方 API Key 实测确认翻译可用（v0.2.1，2026-12-20，用户反馈）。
3. **阶段 3（已完成，v0.2.1）**：正文识别、视口懒加载、MutationObserver 动态内容、双语注入与主题、
   站点规则（含 Reddit）、`Alt+A` 双语/原文切换、悬浮球拖动均已实现；
   `Alt+W` 强制整页（忽略正文根节点/站点特定排除规则扫描，再按恢复视口懒加载，面板也有整页按钮）、
   按住修饰键（默认 Control）悬停单段翻译（临时译文、取消与清理、命中缓存、不重复自动翻译项）已接入。
   验证：typecheck / build 通过；Chrome 159（临时 profile，headless）+ 本地 OpenAI 兼容 mock 46 项断言通过，
   详见 `docs/VERIFICATION-web-translation.md`。
4. **阶段 4（已完成，v0.2.1）**：独立 PDF 双语阅读器（拖入本地 PDF、Popup 接管当前在线 PDF URL、
   左右对照（左原文页面 / 右原位译文排版 PDF 页面）+ 双向点击高亮、原位译文浮层显隐）；模式 A 本地排版（PDF.js transform/BBox 提取、
   段落/缩进/双栏重排、公式/页眉页脚/页码锁定、三引擎批量翻译、`pdf-lib` + `@pdf-lib/fontkit`
   白色遮罩 + 自适应折行/字号 + 内嵌 Noto Sans SC 子集字体，下载始终为纯译文单语原位排版 PDF（不含原始页面/双页对照）；
   模式 B 仅完成配置、`IPdfLayoutTranslator` 适配层与可读的预留提示。验证见 `docs/VERIFICATION-stage-4.md`。
5. **阶段 5（已完成，v0.3.0）**：YouTube 双语字幕全链路——MAIN world 读取
   `ytInitialPlayerResponse` / `getPlayerResponse()` 全部轨道（人工/ASR 区分）并旁路拦截页面自身 `/api/timedtext`
   （fetch + XHR）与 `/youtubei/v1/player`；Background `youtube/timedtext` 受限代理；SPA `yt-navigate-finish` 等事件
   重置与取消；ASR 按时间间隙/标点合并语义句、三引擎批量翻译（DeepSeek 字幕语境 25 句编号批处理）并按字符比例
   映射回原始 `tStartMs`/`dDurationMs`；`.html5-video-player` 内 Shadow DOM 双语字幕层（接管原生 CC、主副顺序、
   字号、原/译颜色、半透明背景、拖拽垂直位置）；`.ytp-right-controls` 原生风格「译」按钮与菜单（开关、轨道切换、
   重试、下载，菜单打开时阻止 `ytp-autohide`）；导出 `.srt`/`.vtt`/`.ass`（双语不同颜色）/`.txt`（可带时间戳），
   内容支持双语（原上译下/译上原下）/仅译文/仅原文，文件名 `标题_语言代码_双语|译文|原文.ext`；Popup 字幕卡片、
   Options「YouTube 字幕」分区与实时预览（v0.4.4 起双语字幕默认关闭，需用户在 Options/Popup/播放器「译」菜单显式开启）。验证：typecheck/build 通过；纯逻辑 12 组断言、Chrome 159 fixture
   65 项断言、Popup+Options 20 项断言、真实 YouTube 11 项冒烟断言，详见 `docs/VERIFICATION-stage-5.md`。
6. **阶段 6（已完成，v0.6.0）**：图片与漫画翻译全链路——通用入口（Context Menu「翻译此图片」、>150×150 图片悬停「译」、
   右键/悬停图片与 Popup「翻译本页图片」按钮）、漫画模式（Popup 开关、大尺寸图片 IntersectionObserver 懒加载 + 预取下一张、
   MutationObserver/load 防抖重扫、Alt+I 原图/译图切换）；Background 图片取件（Referer、magic 校验、10 MB/20 秒上限、
   data URL 防 CORS/Canvas 污染）；管线 A OpenAI Vision 兼容（Vision 提示词/严格 JSON 数组解析/颜色与方向校验；
   visionBaseUrl/ApiKey/Model 留空回退 DeepSeek 配置）；管线 B 本地 OCR + 三引擎翻译（内置离线 Tesseract.js 7.0.0
   offscreen worker，eng/jpn/kor 模型随包；或本地 HTTP OCR 后端 JSON 契约；DeepSeek 漫画模式专用二次元口语/拟声词提示词）；
   Canvas 智能擦除（边缘内缘主背景色/均值）与自适应重绘（横/竖排自动判断或强制横排、二分最大字号、CJK 竖列、对比色+描边、
   最长边 2600px）；Shadow DOM 覆盖层精准跟随 `<img>`、原图悬停透视/关闭、错误/加载 pill；Popup「图片与漫画」卡片、
   Options「图片与漫画」分区（管线、Vision 端点/密钥/模型、OCR 来源、离线语言、本地 URL、强制横排）。验证：typecheck/build
   通过；纯逻辑 13 组、Chrome 159 HTTPS 跨域图片 fixture 42 项、OCR+Options/Popup 24 项、手动页面控制（Popup/右键/快捷键/无悬浮球）17 项、YouTube 默认关闭 7 项、
   阶段 5 回归 65+20+12 项，详见 `docs/VERIFICATION-stage-6.md`。已知边界：Tesseract 对复杂竖排漫画质量有限（推荐 Vision）；本地后端需遵循约定协议；
   `object-fit: contain/cover` 对齐未适配；图片翻译结果未持久化缓存。

每个阶段结束必须更新本文件的“阶段状态”，并完成至少：类型检查、生产构建、实机冒烟验证。

## 6. 验证命令

```bash
npm run typecheck   # tsc --noEmit（先由 wxt prepare 生成 .wxt 类型）
npm run build       # 生产构建到 dist/chrome-mv3（WXT outDir 已设为可见的 dist）
npm run dev         # WXT 开发模式，热重载并启动 Chrome
```

- 优先用真实 Chrome 加载 `dist/chrome-mv3-dev`（npm run dev 生成的开发构建）或 `dist/chrome-mv3` 验证页面行为。
- `dist/chrome-mv3-dev` 依赖正在运行的 WXT HMR WebSocket（`ws://localhost:3000`），**不能脱离 `npm run dev` / `npm run dev:server` 手动安装**；手动加载应使用 `dist/chrome-mv3`。文档/提示必须明确这一点，避免 `ERR_CONNECTION_REFUSED`。
- 修改 DOM 注入后，检查宿主页面 `<head>` 没有新增插件的 `<style>`；UI 与样式在 Shadow Root 内。
- 不把 `dist/`、`.output/`、`.wxt/`、`node_modules/`、密钥文件提交进仓库。

## 7. 阶段状态

| 阶段 | 状态 | 备注 |
| --- | --- | --- |
| 阶段 1 | 已完成 | 脚手架、类型/消息、Background 路由、Popup/Options/Content Shadow UI；已通过 typecheck/build 与 Chrome for Testing 实机冒烟；`npm run dev` 已实测可加载到 Chrome |
| 阶段 2 | 已完成 | 三引擎/缓存/队列/重试/取消/DeepSeek 批量协议已落地；Google/Microsoft 已真实联网验证；DeepSeek 经 mock 协议测试，并已由用户用真实官方 API Key 实测翻译可用（v0.2.1，2026-12-20） |
| 阶段 3 | 已完成 | 正文提取/站点规则/IO 懒加载/MutationObserver/双语渲染/主题/Alt+A/Alt+W 强制整页/修饰键悬停单段/悬浮球拖动均已完成并验证 |
| 阶段 4 | 已完成 | PDF.js 阅读器/左右对照（左原文、右原位译文页）+原位叠加/双向定位/纯译文单语原位 PDF 导出/模式 B 预留均已落地并验证 |
| 阶段 5 | 已完成 | MAIN world 轨道/字幕拦截、ASR 断句与 DeepSeek 25 句字幕语境、时间轴回填、Shadow DOM 双语字幕层/拖动、控制栏「译」菜单、SRT/VTT/ASS/TXT 导出、Popup 下载卡片、Options 样式分区均已落地；验证见 `docs/VERIFICATION-stage-5.md`（v0.3.0） |
| 阶段 6 | 已完成 | 图片/漫画翻译：Background 取图+Vision/本地 OCR 双管线+Tesseract offline offscreen、Canvas 擦除重排、悬停/右键/漫画懒加载/原图对比、Popup/Options 入口全部落地；**v0.6.0 移除悬浮球**，网页翻译由 Popup 当前页按钮/右键菜单/快捷键手动开启；验证见 `docs/VERIFICATION-stage-6.md`（v0.6.0） |
