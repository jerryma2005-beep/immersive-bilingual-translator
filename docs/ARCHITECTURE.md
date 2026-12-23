# 目录设计与架构说明（阶段 1–6，v0.6.0）

## 1. 目标与边界

- 个人自用、Manifest V3、WXT 构建；不接入账号系统、支付、遥测或远程配置。
- 只允许 Google / Microsoft / DeepSeek 三个翻译内核。
- 阶段 1（骨架）、阶段 2（三引擎 + EngineManager + Dexie 缓存）、阶段 3（网页双语、整页/悬停快捷键）已完成。
- 阶段 4 已完成：独立 PDF.js 双语阅读器、模式 A 本地排版翻译/导出，以及模式 B 的配置与接口适配层预留。
- 阶段 5 已完成：YouTube 双语字幕（MAIN world 轨道/网络桥接、ASR 断句与 DeepSeek 25 句字幕语境、时间轴回填、
  Shadow DOM 字幕层/拖拽、控制栏「译」菜单、Popup 下载卡片、Options 样式分区）。
- 阶段 6 已完成：图片与漫画翻译（悬停/右键/批量入口、漫画模式懒加载+预取下一张、Background 图片取件、Vision / 本地 OCR 双管线 + Tesseract.js 离线 offscreen、三引擎翻译、Canvas 擦除与自适应重排、Shadow DOM 覆盖层、Popup/Options/右键菜单接线；v0.6.0 移除悬浮球，由 Popup、页面右键菜单与快捷键手动开启当前页翻译）。
- 只有 Background 发外部翻译/在线 PDF/YouTube timedtext/图片/OCR 后端请求；Content Script / 扩展页面通过强类型消息请求 Background。
  Tesseract.js 在 Background 管理的 Chrome offscreen 文档中离线运行（不联网）。

## 2. 完整目录结构

```text
.
├── AGENTS.md                         # 长期 AI 编码规则
├── README.md
├── docs/
│   └── ARCHITECTURE.md
├── scripts/
│   └── generate-icons.py             # 生成 public/icon/*.png
├── entrypoints/offscreen/            # 阶段 6：Tesseract.js 离线 OCR（Chrome offscreen 文档）
├── public/
│   ├── tesseract/{worker.min.js,core/,lang/,LICENSE-*,NOTICE.txt}  # 离线 OCR 资源（约 18 MB）
│   ├── icon/{16,32,48,96,128}.png
│   ├── fonts/NotoSansSC-Regular-subset.ttf (+ OFL-NotoSansSC.txt)
│   └── pdfjs/{cmaps,standard_fonts,wasm}/   # PDF.js 本地资源（含许可）
├── package.json
├── tsconfig.json
├── tailwind.config.ts
├── postcss.config.cjs
├── wxt.config.ts
├── entrypoints/
│   ├── background.ts                 # Service Worker 入口，同步注册路由
│   ├── content/
│   │   └── index.tsx                 # defineContentScript：页面会话运行时 + 设置广播 + tab 消息（无悬浮球/无 React UI）
│   ├── youtube-main.content.ts       # 【阶段 5】MAIN world：轨道读取 + fetch/XHR timedtext 旁路
│   ├── offscreen/{index.html,main.ts} # 【阶段 6】offscreen Tesseract.js OCR（Background 创建）
│   ├── popup/
│   │   ├── index.html / main.tsx / App.tsx / style.css
│   │   ├── hooks/useActiveTab.ts
│   │   └── components/{ManualTranslationNotice,EngineSelector,DisplayModePicker,YoutubeDownloadCard,MangaModeCard}.tsx
│   ├── options/
│   │   ├── index.html / main.tsx / App.tsx / style.css / sections.ts
│   │   ├── sections/{EnginesSection,AppearanceSection,ShortcutsSection,PdfSection,YoutubeSection,ImageSection}.tsx
│   │   └── components/               # 各分区小卡片与录制器
│   └── pdf-viewer/                   # 【阶段 4 已实现】独立 PDF 阅读页
│       ├── index.html / main.tsx / App.tsx / style.css
│       ├── hooks/{usePdfWorkspace,usePdfPageCanvas,useTranslatedPreview,workspace-types}.ts
│       ├── components/{ViewerToolbar,EmptyState,SideBySideView,OverlayView,PdfPageView}.tsx
│       └── lib/file-utils.ts
└── src/
    ├── background/
    │   ├── router.ts                 # 消息分发、sender 校验、错误信封
    │   ├── settings-service.ts       # 私/公开配置读写与广播
    │   ├── translation-service.ts    # 翻译/取消/引擎测试代理
    │   └── pdf-fetch.ts              # 在线 PDF 取件（协议/大小/魔数校验）
    ├── components/
    │   ├── BrandMark.tsx
    │   ├── ui/                       # Button / Switch / Inputs / Card / Field / ...
    │   └── ...
    ├── config/
    │   ├── defaults.ts               # 完整默认 Settings
    │   ├── options.ts                # 引擎/主题/模式元数据与类型守卫
    │   └── languages.ts
    ├── store/
    │   ├── settings.ts               # Options 私有设置 Zustand（含 Key，仅扩展页面）
    │   └── public-settings.ts        # Popup/Content 的 PublicSettings Zustand
    ├── types/
    │   ├── settings.ts               # Settings / PublicSettings / Patch
    │   ├── translation.ts            # ITranslatorEngine / TranslateOptions
    │   ├── pdf.ts                    # IPdfLayoutTranslator / PdfDocumentModel / PdfParagraph 等
    │   ├── messages.ts               # 请求/事件协议与信封守卫
    │   └── index.ts
    ├── utils/
    │   ├── messaging.ts              # 唯一 sendRuntimeMessage / onRuntimeEvent
    │   ├── settings-storage.ts       # chrome.storage.local 读写 + 串行队列
    │   ├── normalize-settings.ts     # 合并后边界校验
    │   ├── public-settings.ts        # 私有 → 公开剔除 + 公开补丁白名单
    │   ├── shortcut.ts               # 快捷键录制/匹配
    │   ├── merge.ts / errors.ts / cn.ts
    └── core/
        ├── engines/                  # 【阶段 2 已实现】Google/Microsoft/DeepSeek + EngineManager + queue/protocol
        ├── cache/                    # 【阶段 2 已实现】Dexie 翻译缓存（db.ts / translation-cache.ts）
        ├── dom/                      # 【阶段 3 已完成】extractor / site-rules / watcher / controller / renderer / hover
        ├── pdf/                      # 【阶段 4 已完成】提取/段落/翻译/字体/导出/服务适配
        ├── youtube/                  # 【阶段 5 已完成】字幕轨道/timedtext/断句/时间轴/导出/渲染/会话控制
        └── image/                    # 【阶段 6 已完成】geometry/vision/ocr-blocks/text-layout/renderer/overlay-*/manga-scanner/dom-targets/content-source/controller
```

## 3. 进程/上下文边界

| 上下文 | 可以做什么 | 禁止做什么 |
| --- | --- | --- |
| Background Service Worker | 全部外部网络请求；读写完整 Settings；EngineManager/翻译缓存/并发队列/重试/取消 | 不操作宿主 DOM；不记录 Key |
| Content Script | 读取 PublicSettings；管理 Shadow DOM UI；DOM 提取、IO/MO、译文注入、取消与缓存恢复 | 不发外部 fetch；不接触 API Key / systemPrompt / 自定义 Endpoint |
| Popup / Options（扩展页面） | 读取/写入完整 Settings（经消息，sender 校验）；展示设置 | 不发外部翻译/字幕/图片请求；Options 不绕过后台改存储 |
| PDF 阅读器（扩展页面） | 读取本机 Settings；读取本地文件；渲染 PDF/译文；导出下载；请求 Background 代理 | 不发外部网络请求；不把 API Key 写入 DOM/日志；页面文本仅作为翻译数据 |
| 宿主网页 Main World | 阶段 5 的轻量字幕桥接脚本：读取 `ytInitialPlayerResponse`、旁路监听页面自身的 timedtext/player 响应、调用 `movie_player.setOption('captions','track',…)`、通过 window.postMessage 回传（无密钥、不主动发网络请求） | 不接触任何扩展配置或外部请求 API |
| YouTube timedtext 代理（Background） | 只接受 YouTube 页面 Content Script 的 `youtube/timedtext`，仅代理 `https://*.youtube.com/api/timedtext`（拒绝凭据 URL/重定向、20 秒超时、4 MB 上限），用于部分环境下直取字幕 | 不做通用抓取代理 |

## 4. 配置数据流

```text
Popup / Options UI
  → Zustand store
    → sendRuntimeMessage('settings/update' | 'settings/update-public')
      → Background router (校验 sender)
        → settings-service → storage 串行写队列 → chrome.storage.local
        → mergeWithBase + normalizeSettings
        → broadcast <event> settings/changed (仅 PublicSettings)
          → 各标签页 Content Script 的 public-settings store
```

- `Settings`：完整私有配置；`PublicSettings`：白名单投影，绝不含 `engines.*.apiKey`、Base URL、Prompt 等。
- 公开更新 `settings/update-public` 走独立白名单 `sanitizePublicPatch`，只允许：
  `translation.engine/sourceLang/targetLang`、`displayMode`、`style`、`shortcuts`、
  `image.mangaMode/forceHorizontal`、`shortcuts.toggleImageTranslation`、`youtube.bilingualSubtitles/subtitleOrder/fontSize/originalColor/translationColor/backgroundOpacity/offsetPercent`。
- 完整配置接口 `settings/get`、`settings/update`、`settings/reset` 校验 `sender.id` 且 `sender.url` 必须属于本扩展源；
  Content Script 的 `sender.url` 是宿主网页，因此会被拒绝。不能只检查 `sender.tab`——以标签页打开的 Options 也会带 `tab`。
- 所有写入串行执行，后台返回最新完整配置；前台 store 用 revision 防止乱序覆盖。

### 配置项（阶段 1 已定义）

- `translation`: engine、sourceLang、targetLang、concurrency（1–10）、batchCharLimit（200–12000）。
- `engines.google`: authMode（free/official）、apiKey。
- `engines.microsoft`: authMode（edge/azure）、apiKey、region。
- `engines.deepseek`: apiKey、baseUrl（默认 `https://api.deepseek.com`）、
  model（默认 `deepseek-flash`，官方 API 当前指向 DeepSeek-V4.1-Flash-1214；旧默认/已下线的
  `deepseek-v4.1-flash-*`、`deepseek-chat`、`deepseek-reasoner` 在官方 Base URL 下自动迁移）、systemPrompt。
- `style`: theme（muted/bar/underline/highlight/blur）、translationColor、fontSize。
- `shortcuts`: toggleBilingual、toggleImageTranslation（默认 Alt+I）、translateFullPage、hoverTranslate。
- **站点名单（v0.5.0 已移除）**：设置中不再有 `siteRules`，Options 不再有「网站规则」分区，Popup 不再有当前网站开关；
  远程/用户站点黑白名单代码（`src/utils/site.ts`、`HostListEditor`、`SitesSection`、`SiteToggleCard`）全部删除。
  `Settings.version=5`；旧存储的 `siteRules` 在 `mergeWithBase` 时因基准不再包含该键而被自动丢弃。
  **网页翻译默认关闭、只由用户在内容脚本内存中手动开启**：`usePageSessionStore.enabled` 默认 `false`，
  每次页面加载/刷新重置；通过 Popup 的「翻译当前页 / 恢复原文」按钮、网页空白处右键菜单「翻译此页面 / 恢复原文」，
  或 `Alt+A`（`Alt+W` 整页）开启，不写配置、不按 hostname 记忆。v0.6.0 已移除悬浮球/控制面板/拖动 hook 与 `content/style.css`。
  对 `version < 4` 的配置一次性将 `youtube.bilingualSubtitles` 设为 `false`（v0.4.4 起默认关闭 YouTube 双语字幕）。
- `pdf`: layoutMode（local/service）、localServiceUrl（默认 `http://127.0.0.1:7860`）。
  `normalizeSettings` 校验模式与 http/https 服务地址；Options 已有独立 PDF 分区。下载文件固定为纯译文单语原位排版，
  不再提供包含原始页面的双页导出选项。
  `youtube`: bilingualSubtitles（默认 **false**，用户显式开启后才翻译）、subtitleOrder（original-first/translation-first）、fontSize（12–48）、
  originalColor / translationColor（#RRGGBB）、backgroundOpacity（0–1）、offsetPercent（距播放器底部 2–70%）。
  Options「YouTube 字幕」分区提供实时预览；播放器拖拽字幕层会经公开配置通道写回 offsetPercent。
  `image`: pipeline（vision/local-ocr）、mangaMode、forceHorizontal、ocrBackend（tesseract/local）、ocrLanguages（eng/jpn/kor 子集）、
  visionBaseUrl / visionApiKey / visionModel（三项留空分别回退 DeepSeek Base URL / API Key / Model）、localOcrUrl（默认 http://127.0.0.1:8000）。
  Options「图片与漫画」分区可配置；`PublicSettings.image` 仅下发 `mangaMode` 与 `forceHorizontal`（不泄露 Vision/OCR 端点或 Key）。

## 5. 消息协议（阶段 1–6）

| type | 请求 | 响应 | 调用方 |
| --- | --- | --- | --- |
| `app/ping` | `{ nonce }` | `{ nonce, receivedAt, version }` | 任意扩展上下文（调试/冒烟） |
| `settings/get` | `null` | `Settings` | 仅扩展页面（Options） |
| `settings/update` | `{ patch: SettingsPatch }` | `Settings` | 仅扩展页面 |
| `settings/reset` | `null` | `Settings` | 仅扩展页面 |
| `settings/get-public` | `null` | `PublicSettings` | Popup / Content |
| `settings/update-public` | `{ patch: PublicSettingsPatch }` | `PublicSettings` | Popup / Content |
| `translation/translate` | `{ requestId, texts, from?, to?, purpose?, title? }` | `{ translations, engine, model, cacheHits }` | Content（Background 统一选引擎与密钥；`purpose:'subtitle'` / `'manga'` 启用 DeepSeek 字幕 / 漫画提示词） |
| `translation/cancel` | `{ requestId }` | `{ cancelled }` | Content |
| `engine/test` | `{ engine }` | `EngineTestResult` | 仅扩展页面（Options 测试按钮） |
| `pdf/fetch` | `{ url }` | `{ base64, fileName, size, contentType }` | 仅扩展页面（PDF 阅读器 / Popup 接管流程） |
| `youtube/timedtext` | `{ url }` | `{ text, contentType }` | YouTube 页面 Content Script（Background 限定 YouTube `/api/timedtext` 代理） |
| `image/translate` | `{ requestId, imageUrl? \| imageDataUrl?, mangaMode }` | `ImageTranslateResult`（data URL + width/height + ImageTextBlock[] + pipeline + model） | 仅 http/https 网页 Content Script（Background 取图 → Vision 或 OCR+三引擎 → 规范化文字块） |
| `image/cancel` | `{ requestId }` | `{ cancelled }` | 仅 http/https 网页 Content Script（中止抓图/Vision、取消三引擎翻译请求、offscreen OCR 取消） |

响应统一为 `{ ok: true, data } | { ok: false, error: { code, message } }`；事件统一为
`{ channel: 'event', type, payload }`。`sendRuntimeMessage` 失败时抛带 `code` 的 `AppError`。
翻译请求只接受文本与语言，不接受任意 URL/Header/Key；引擎与凭据由 Background 读取已保存配置后决定。
`pdf/fetch` 只接受扩展页面来源与 http/https URL（拒绝凭据 URL、30 秒超时、50 MB 上限、`%PDF-` 魔数校验），
不能用于抓取任意网页或绕过扩展页面之外的前台调用。
`youtube/timedtext` 只允许 `sender.url`/`sender.tab.url` 为 `*.youtube.com` 的 Content Script 调用，URL 固定为
`https://*.youtube.com/api/timedtext` 并强制 `fmt=json3`；不接受任意 Header/Key，不透传任意域名的 URL。

`image/translate` 只接受有 `sender.tab` 且 `sender.url` 为 http/https 的 Content Script；同一请求只能提供 `imageUrl` 或
`imageDataUrl` 之一。`imageUrl` 仅接受 http/https（拒绝带账号密码 URL、最长 4096 字符、20 秒超时、10 MB 流式上限），
Background 带页面 Referer 与 cookies 拉取，按 `content-type` 拒绝 HTML，并以魔数仅接受 PNG/JPEG/WebP/GIF/BMP；
`imageDataUrl` 仅接受 `data:image/(png|jpeg|webp|gif|bmp);base64,...`（≤10 MB）。返回的 `imageDataUrl` 由 Background 生成/校验，
Content Script 用它绘制 Canvas，不受原图 CORS 影响。管线 A 发出的 Vision 请求（OpenAI 兼容 `/chat/completions`，`image_url` data URL）
与管线 B 的本地 OCR HTTP 请求同样只在 Background 发起。

**Background ↔ offscreen OCR 内部通道**：`OffscreenMessageMap` 定义 `ocr/run` `{requestId, imageDataUrl, languages}` →
`{blocks: OcrPixelBlock[]}` 与 `ocr/cancel` `{requestId}` → `{cancelled}`；信封 `{channel:'mit-offscreen', type, payload}`，
由 `messaging.ts` 的 `sendOffscreenMessage` / `onOffscreenRequest` 封装。offscreen 监听只接受扩展源且 sender.id === 扩展 id 的上下文
（拒绝网页 Content Script），消息不经过 Background 路由、不包含 API Key/Prompt。Tesseract 在 offscreen 中使用本地
`workerPath` / `corePath` / `langPath` 与 `workerBlobURL:false`，FIFO 串行队列 + 取消时 terminate worker。

**本地 HTTP OCR 后端契约**：Background `POST {localOcrUrl}/ocr`，JSON body
`{ image: base64, mimeType, width, height, languages: ['eng'|'jpn'|'kor'], manga: boolean }`；响应
`{ width?, height?, blocks: [{ bbox: [ymin,xmin,ymax,xmax]（0–1 或 0–100）或 {x0,y0,x1,y1} 像素, text, direction?, confidence? }] }`。
PaddleOCR / manga-image-translator 等本地服务只需加一层遵循该 JSON 的适配器。

**标签页点对点协议（Background/Popup → Content Script）**：`TabMessageMap` 定义 `youtube/get-snapshot` →
`YoutubeSubtitleSnapshot | null`、`image/translate-src` `{ srcUrl }` → `{ handled }`、`image/translate-page` `null` → `{ count }`、
`translation/get-page-state` `null` → `PageTranslationState`、`translation/set-page-enabled` `{ enabled }` → `PageTranslationState`、
`translation/toggle-page` `null` → `PageTranslationState`；信封为 `{ channel: 'tab-request', type, payload }`，由 `messaging.ts` 的
`sendTabMessage` / `onTabRequest` 封装。snapshot 只含视频标题、轨道摘要、字幕时间轴与翻译进度，不含带签名的 `baseUrl`。
Popup 只在当前活动标签页是 YouTube 时显示字幕卡片；对普通 http/https 页面显示 `PageTranslationCard`：轮询 `get-page-state`，
点击「翻译当前页 / 恢复原文」发送 `set-page-enabled`。Background `contextMenus.onClicked` 处理图片菜单（`image/translate-src`）
与网页菜单 `翻译此页面 / 恢复原文`（`translation/toggle-page`）。这些会话消息仅改内容脚本内存的 `usePageSessionStore`，不写配置/站点名单。

## 6. 样式隔离

- 普通网页正文翻译不再注入任何常驻 UI：v0.6.0 移除了 WXT `createShadowRootUi` 悬浮球/控制面板与 `content/style.css`，
  Content Script 仅在内存中运行页面会话（`usePageSessionStore` 默认 `enabled=false`），无 `my-immersive-root` 宿主节点。
- 注入的图片/漫画 UI 使用独立 Shadow DOM `<my-immersive-image-ui>`（见下）；YouTube 字幕/控制菜单也各自使用 Shadow DOM，
  参见后文。
- 构建时 `scripts/postcss-rem-to-px.cjs` 把扩展页面 Tailwind/手写 CSS 的 `rem` 换算为 px（1rem=16px），
  避免宿主 `<html>` 根字号影响任何仍注入页面的样式；扩展页面根字号本为 16px，换算不改变视觉。
- 扩展页面 CSS（含 Tailwind preflight）只供 popup/options/pdf-viewer 使用；内容脚本不再引入全局/Shadow Tailwind。
- 页内译文节点为 `<font class="my-immersive-trans">`，主题/颜色/字号全部通过内联 style 施加，不注入全局样式表；
  原文节点不被替换或改写（仅「仅译文」模式临时设置 display:none，可恢复）。
- 图片/漫画 UI 使用单一 Shadow DOM 层 `<my-immersive-image-ui>`（`position:fixed; inset:0; pointer-events:none`）：
  每个翻译结果为一个 fixed 定位的 Canvas 覆盖 `.frame`（rAF 跟随 `<img>.getBoundingClientRect()`）、状态 pill、
  悬停「原图」透视按钮与关闭按钮；另有一个 `.hover-btn`「译」按钮。所有样式来自 Shadow 内静态 CSS（`overlay-styles.ts`），
  Shadow 边界阻止 click/pointer/wheel/key 冒泡；不修改原 `<img>`、不向 `<head>` 注入样式。
- YouTube 播放器 UI 也全部在 Shadow Root：`<my-immersive-yt-subtitles>`（挂载在 `.html5-video-player` 内）只含字幕层，
  `<my-immersive-yt-control>`（挂载在 `.ytp-right-controls`）含原生风格「译」按钮与菜单；两者用独立的静态 CSS 字符串，
  不依赖宿主 Tailwind；Shadow Root 边界阻止指针/键盘/滚轮事件向宿主冒泡。原生 CC 通过给 `.ytp-caption-window-container` /
  `.ytp-caption-window` 写内联 `display:none`（可恢复）来隐藏，MutationObserver 应对播放器重建，不向 `<head>` 注入样式。
- Tailwind 选择 v3 + PostCSS（而非 v4 的 Vite 插件）：v4 会生成 `@property`，WXT 必须把它提升到宿主 `<head>`，
  与“宿主页面零样式注入”的目标冲突。

## 7. 存储

- `chrome.storage.local` 键：`immersiveBilingual.settings`，结构为 `Settings`。
- IndexedDB / Dexie（已实现）：数据库 `myImmersiveTranslate` 的 `translations` 表，缓存键为
  `engine + model + targetLang + sha256(text)`；只保存源文、译文与模型标识，不存 API Key。术语表尚未建表。
- 不使用 `localStorage` 保存配置、译文或术语。图片/漫画结果（Vision blocks/Canvas 渲染）当前不持久化缓存；
  管线 B 的 OCR 文本翻译仍命中上述 EngineManager 缓存。offscreen Tesseract 训练数据缓存在扩展源的 IDB（`cacheMethod:'write'`，
  加载后由 Tesseract 管理，不含用户数据）。

## 8. 视觉与交互入口

- **Popup（380px）**：手动翻译提示（网页翻译默认关闭、仅在当前页面手动开启）、三引擎选择、显示模式选择、打开 Options；接收并广播设置等。
  YouTube 页面额外显示「YouTube 字幕」卡片：双语开关、当前视频标题、状态/翻译进度、格式/内容选择与下载（读取
  Content Script 的只读快照；参数变更/下载均在 Popup 本机完成）。所有 http/https 页面显示「图片与漫画」卡片：
  「开启当前页漫画翻译模式」switch（写公开配置 `image.mangaMode`），以及悬停/右键使用提示。
- **Options**：翻译引擎（含真实「测试连接与延迟」按钮）、双语样式实时预览、快捷键录制、PDF
  （本地排版/服务模式、服务地址；说明下载为纯译文单语原位 PDF）、YouTube 字幕（开关、主副顺序、字号、原/译颜色、
  背景遮罩、垂直位置与实时预览）、图片与漫画（管线 A Vision / 管线 B 本地 OCR，Vision Base URL/Model/API Key，
  OCR backend 内置 Tesseract.js/本地 HTTP、离线语言 eng/jpn/kor、本地服务 URL、漫画译文强制横排）。
- **Popup**：页面翻译卡片（`PageTranslationCard`：读取当前页会话状态并手动「翻译当前页 / 恢复原文」）、引擎、显示模式、完整设置，以及「用 PDF 阅读器接管当前页」入口
  （http/https 当前标签页 URL 自动传给阅读器；非 PDF 由 Background `pdf/fetch` 拒绝）。
- **Content 页面运行时（v0.6.0 起无悬浮球）**：`entrypoints/content/index.tsx` 只负责 `TranslationController`/YouTube/图片控制器接线、
  公共设置广播订阅与内容页会话同步；不挂载任何 React/DOM 常驻 UI。`usePageSessionStore.enabled` 默认 false；
  Popup 的「翻译当前页」/右键「翻译此页面」/`Alt+A`/`Alt+W` 修改会话状态后即时 `setActive`/`setFullPage`。
- **正文翻译**：`extractBlocks` 只读提取 → `TranslationController` 批次（每批 ≤20 段）→
  Background `EngineManager`（字符上限打包/队列/重试/缓存）→ `item-view` 渲染；
  `IntersectionObserver(rootMargin: 100% 0px 100% 0px)` 懒加载；`MutationObserver` 260ms 防抖。
  `Alt+W`（可自定义）切换强制整页：忽略正文根节点/站点特定排除规则扫描 `body`，仍保留安全与站点排除区，
  所有候选直接进入翻译队列；再按一次恢复视口懒加载，动态新增节点按当前模式处理。
- **悬停单段**：`HoverTranslationController` 监听修饰键（默认 Control，可自定义）与指针移动，
  `hover-target.ts` 按与提取器一致的规则定位当前块（同样过滤代码/输入/导航/插件 Shadow UI）；
  `HoverPreview.ts` 在原文后插入带 `data-mit-hover` 的临时译文（先显示「翻译中…」占位），
  松开修饰键、移出、失焦、设置变化或页面状态变化时移除并取消未完成请求；与自动翻译管理的块去重，
  单段请求仍走 Background `translation/translate` 并命中 EngineManager 缓存。
- **站点规则**：`src/core/dom/site-rules.ts` 预置 GitHub / X / Reddit / Hacker News / Medium / Substack / arXiv；
  Reddit 规则在本地 Reddit 结构 fixture 上验证仅翻译标题、帖子正文、列表、引用与评论段落，跳过用户名、按钮、导航和代码。
- **主题**：muted / bar / underline / highlight / blur，通过 `renderer.ts` 内联样式实时应用；Options 预览一一对应。
- **图片/漫画（阶段 6）**：Content `ImageTranslationController` 在所有 http/https 页面运行：`pointermove`（capture）判断
  `img` >150×150 并在 Shadow 层显示「译」按钮；点击 → `resolveImageSource`（远程 http/https 交 Background，blob/data 本地转 data URL）→
  Background `image/translate`（限流并发 2，可取消）→ `layer.showResult` 用 Background 返回的 data URL 画 Canvas 覆盖层；
  右键「翻译此图片」由 Background `contextMenus` 触发 tab `image/translate-src` → `findImageBySrc`；浮动球「翻译本页图片」收集
  最多 24 张 >150×150 图片入队。漫画模式 `MangaScanner`（IntersectionObserver rootMargin `50% 0px 50% 0px` + MutationObserver/load/resize
  350ms 防抖，候选为大尺寸且不在导航/页脚/插件 UI 的图片）在候选接近视口时回调当前图片并预取 `candidates[i+1]`；
  关闭模式/组件失效时 `clearAll` 取消帧/队列/在途请求。Canvas `drawTranslatedImage` 在离屏 canvas 上按自然尺寸（最长边 ≤2600px）绘制、
  bbox 内缘 10%（≤24px）采样主背景色（4bit 分桶，主色覆盖<45% 退回均值）→ 扩边擦除 → 按 `direction`/bbox 宽高比+CJK 自动横竖排
  （`forceHorizontal` 可强制横排）→ `fitHorizontalText`/`fitVerticalText` 二分 6–96px 最大字号 → 依据 sRGB 亮度选黑/白字与反色描边 →
  裁剪到 bbox 居中绘制。`Alt+I` shortcut 切换 host `.show-original`（隐藏全部 Canvas 显示原图）。
  管线 A `callVisionModel` 用 `buildVisionPrompt`（含漫画口语/拟声词要求）与严格 JSON 解析；管线 B 先用
  `runOffscreenOcr`（Tesseract.js WASM）或 `callLocalOcr` 得到原始文字块，再以 `purpose:'manga'`（漫画模式）经 EngineManager 三引擎翻译。
- **YouTube 字幕（阶段 5）**：`entrypoints/youtube-main.content.ts`（MAIN world，document_start）读取
  `ytInitialPlayerResponse` / `movie_player.getPlayerResponse()`，解析全部 `captionTracks`（`kind=asr` / `a.` 前缀为
  ASR，其余为人工）并通过 window.postMessage 发给隔离世界；同时包装 `fetch`/`XMLHttpRequest` 旁路读取页面自身
  `/api/timedtext` 与 `/youtubei/v1/player` 响应副本（不主动发请求、不改页面响应）。隔离世界 `YouTubeSubtitleController`
  监听 `yt-navigate-finish` 等事件与 URL 轮询，路由切换时重置会话并取消在途请求；`SubtitleSession` 负责轨道选择、
  字幕加载（`CueLoader` 并行尝试 Background `youtube/timedtext` 与页面 timedtext 捕获，7 秒超时后可读错误）、
  `segmentCues` 按时间间隙/句末标点合并语义句、`SubtitleTranslationRunner` 每批 25 句发 `purpose:'subtitle'` 请求、
  `buildDisplayCues` 按源文字符权重拆分回原始 cue 时间轴；DeepSeek 由 `DeepSeekPrompts` 注入字幕语境与转义后的视频标题。
  `SubtitleOverlay` 在 Shadow DOM 渲染当前 cue（rAF 读取 `video.currentTime`，点击/拖拽不冒泡），原生 CC 用
  `NativeCaptionHider` 内联隐藏并可恢复；`YouTubeControls` 在 `.ytp-right-controls` 渲染「译」按钮、开关、轨道选择、
  重试与下载菜单（打开时阻止 `ytp-autohide`）。`export.ts`/`filename.ts` 生成 SRT/VTT/ASS/TXT 与安全文件名。
- **PDF 阅读器**：`entrypoints/pdf-viewer/` 使用 pdfjs-dist（worker/cmaps/standard_fonts/wasm 全在本机扩展包内）
  把页面渲染到 Canvas；`extractPdfModel` 提取文本项 transform/字号/宽度/BBox → `buildDocumentModel`
  做行聚类/分栏合并/公式与页眉页脚锁定。左右对照视图左侧 Canvas 渲染原始 PDF，右侧用
  `useTranslatedPreview` 调用模式 A 的 `buildTranslatedPdf` 生成单语原位译文 PDF 后再用 PDF.js 逐页渲染
  （同页同版式：遮罩/折行/字号/嵌入字体），不是结构化段落文本流；`SideBySideView` 让左侧滚动驱动右侧
  同步滚动、点击任一侧文本双向高亮同一段落；`OverlayView` 用段落 BBox 渲染可显隐的绝对定位译文浮层。
- **PDF 模式 A**：`translatePdfParagraphs`（20 段/批，`AbortController` + Background cancel，命中 EngineManager 缓存）
  → `exportLocalPdf`：`pdf-lib` 遮罩原段落 BBox（白色）→ `fitTextToBox` 按框宽折行/自适应字号 →
  内嵌 `public/fonts/NotoSansSC-Regular-subset.ttf`（OFL，fontTools 预裁剪；Fontkit 直接嵌入该子集文件，避免 pdf-lib 二次 subset 缺字）
  → 纯译文单语原位排版 PDF（与原页同尺寸/页数，只替换文本区，保留图片/图表/公式；不包含原始页面）；不修改原文件，通过 Blob 下载。
  阅读器右栏的“原位译文排版”也复用 `buildTranslatedPdf`（`useTranslatedPreview`）生成该 PDF 后渲染，保证预览与下载一致。
  排版优化：目录行按条目拆分（只翻译标题、导出重建点线与页码）、图示标签按水平重叠/错位断段、
  页面底缘正文不再误判页眉页脚、单行保持原字号、关闭字体 locl 等 shaping 避免数字变全角/错码。
- **PDF 模式 B（预留）**：Options 可配置 `localServiceUrl`，`ServicePdfLayoutTranslator` 实现
  `IPdfLayoutTranslator` 契约并返回可读的 `NOT_IMPLEMENTED` 提示；具体 PDFMathTranslate / BabelDOC REST
  协议与 Background 代理留待后续，不在当前版本伪造成功。

## 9. 权限策略

当前 manifest（WXT 生成）：

- `permissions`: `storage`, `activeTab`（阶段 5 未新增）、`contextMenus`（右键「翻译此图片」）、`offscreen`（Tesseract.js 本地 OCR 文档）。
- `host_permissions`: `<all_urls>`（用户要求；Background 代理和 Content 注入都需要）。
- Content Script：隔离世界 `matches: <all_urls>`, `run_at: document_idle`；另有一条 MAIN world
  `matches: ['*://*.youtube.com/*']`, `run_at: document_start`, `"world": "MAIN"`（只读轨道/旁路捕获，不持密钥）。
- `options_ui.open_in_tab = true`。
- 下载通过 Popup/Content 内的 Blob + `<a download>` 触发，未申请 `downloads` 权限；真实浏览器中 Popup 由用户点击工具栏图标打开
  （自动化验证时由 service worker 调用 `chrome.action.openPopup()` 打开真实 action popup），无需 `tabs` 权限（`<all_urls>` 可读 URL）。
- `content_security_policy.extension_pages = "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'"`：
  PDF.js 的 JPEG2000/JBIG2/QCMS 处理会编译随包内置的 wasm（`public/pdfjs/wasm`），MV3 默认的
  `script-src 'self'` 会阻止 `WebAssembly.instantiate`，因此只显式放开 `'wasm-unsafe-eval'`，不放宽
  `'unsafe-eval'`；所有脚本和 wasm 资源仍来自扩展包自身。
- 无 `tabs`、`scripting`、`downloads` 等权限；右键菜单用 `contextMenus`，离线 OCR 用 `offscreen`，下载仍用 Blob `<a download>`。
  `public/tesseract/` 只由扩展页/offscreen 读取，不列入 `web_accessible_resources`（网页无法直接访问扩展资源）。
- 开发模式使用 `web-ext@10.10+`（WXT 的可选 peer）：它通过 CDP `Extensions.loadUnpacked` 加载未打包扩展，
  兼容 Chrome 137+ 移除 `--load-extension` 之后的正式版 Chrome；`npm run dev` 会自动打开临时 profile 的 Chrome。

## 10. 后续阶段落地文件

- **阶段 2（已实现）**：`src/core/engines/{GoogleEngine,MicrosoftEngine,DeepSeekEngine,EngineManager,http,text,queue,errors,DeepSeekProtocol}.ts`；
  `src/core/cache/{db,translation-cache}.ts`；`src/background/translation-service.ts`；Options `EngineTestButton`。
- **阶段 3（已完成）**：`src/core/dom/{extractor,site-rules,renderer,item-view,TranslationPageWatcher,TranslationController,PageShortcutController,controller-types}.ts`；
  整页/悬停：`hover-target.ts`、`hover-modifiers.ts`、`HoverPreview.ts`、`HoverTranslationController.ts`；
  v0.6.0 已移除当时的悬浮球拖动 UI（`useDraggableFab.ts`）；仍覆盖 `Alt+A`、`Alt+W`、修饰键悬停单段。
- **阶段 4（已完成）**：`entrypoints/pdf-viewer/{App.tsx,components/,hooks/,lib/}`；
  `src/core/pdf/{extract-lines,paragraph-geometry,paragraphs,line-rules,document-model,pdfjs,translate-paragraphs,text-layout,font,export-pdf,hit-test,local-translator,service-translator,create-translator}.ts`；
  `src/types/pdf.ts`；`src/background/pdf-fetch.ts`；Options `PdfSection`；Popup PDF 入口。
  依赖 `pdfjs-dist`、`pdf-lib`、`@pdf-lib/fontkit`；字体与 PDF.js 资源在 `public/fonts`、`public/pdfjs`，附 OFL 与 PDF.js 资源许可。
  当前支持可选文本 PDF；扫描件/OCR、加密 PDF、旋转页面的精确重排为已知边界（公式/页眉页脚已锁定保持原样）。
- **阶段 5（已完成，v0.3.0）**：`entrypoints/youtube-main.content.ts`；`entrypoints/content/index.tsx` 接线；
  `src/core/youtube/{main-world,main-hooks,bridge,tracks,timedtext,segmenter,timeline,translator,cue-loader,subtitle-session-base,subtitle-session,subtitle-session-utils,controller,overlay,overlay-styles,native-captions,controls,controls-dom,controls-styles,export,filename,export-choices,status,url,player-dom}.ts`；
  `src/types/youtube.ts`；`src/background/youtube-timedtext.ts`；`src/utils/download.ts`；`src/core/engines/{DeepSeekPrompts,translation-input}.ts`；
  Popup `YoutubeDownloadCard`；Options `YoutubeSection` + `SubtitlePreview`。验证见 `docs/VERIFICATION-stage-5.md`。
  已知边界：真实 YouTube 在无头/无 PO Token 环境可能返回 200 空 timedtext（插件给出可读错误并恢复原生 CC）；
  同时存在人工与自动字幕的语言在页面 `setOption` 路径下通常由 YouTube 自行选择人工字幕，Background 直取路径可精确取轨道。
- **阶段 6（已完成，v0.6.0）**：`entrypoints/offscreen/{index.html,main.ts}`；`entrypoints/background.ts` 注册图片右键菜单；
  `src/core/image/{geometry,vision,ocr-blocks,text-layout,renderer,overlay-layer,overlay-frame,overlay-hover,overlay-styles,manga-scanner,dom-targets,content-source,controller}.ts`；
  `src/background/{image-source,image-vision,image-local-ocr,image-service,image-menu,offscreen-ocr}.ts`；`src/types/image.ts`；
  `src/utils/messaging.ts`（offscreen 通道）；`public/tesseract/*`；Popup `MangaModeCard`；Options `ImageSection` + `ImagePipelineFields`；
  `entrypoints/content/index.tsx` 运行时接线（无悬浮球，v0.6.0）；右键菜单模块 `image-menu.ts` 同时注册图片与当前页面菜单。
  验证见 `docs/VERIFICATION-stage-6.md`。
  已知边界：Tesseract 复杂竖排漫画 OCR 质量有限（推荐 Vision 或本地专用后端）；本地 OCR 后端需符合 JSON 契约；
  覆盖层按 `<img>` 渲染盒对齐，`object-fit: contain/cover` 的留白/裁切未映射；图片翻译结果未持久化缓存；
  Vision 直接发送原始 data URL（≤10 MB），需模型支持 OpenAI vision `image_url`。

所有新增外部请求仍必须通过 Background；所有新增 UI 仍必须进入 Shadow DOM；所有源码文件 < 300 行。
