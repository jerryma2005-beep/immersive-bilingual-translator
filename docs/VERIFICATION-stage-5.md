# 阶段 5 YouTube 双语字幕验证记录（2026-12-20，v0.3.0）

## 构建与静态检查

- `npm run typecheck`：通过（TypeScript strict）。
- `npm run build`：通过，WXT 输出 `dist/chrome-mv3`；manifest 的 `content_scripts` 含两条：
  - 隔离世界：`matches: ["<all_urls>"]`、`run_at: document_idle`、`content-scripts/content.js`；
  - MAIN world：`matches: ["*://*.youtube.com/*"]`、`run_at: document_start`、`world: "MAIN"`、`content-scripts/youtube-main.js`。
- 未申请新权限（仍为 `storage`、`activeTab`、`host_permissions: ["<all_urls>"]`）。
- 所有新/改源文件 < 300 行；接近 250 行已拆分（`overlay-styles`、`filename`、`controls-dom`、`subtitle-session-*` 等）。
- 新增/修改未使用 `any` / `@ts-ignore`，未引入新依赖（下载用 Blob + `<a download>`，无 `downloads` 权限）。
- 版本：`package.json` / `package-lock.json` / `wxt.config.ts` / manifest → **0.3.0**。

## 纯逻辑断言（12 组，全部通过）

用 Vite/Rolldown 打包后在 Node 26 运行临时测试脚本；覆盖：

1. `parsePlayerSnapshot`：标题、视频 ID、人工/ASR（`kind=asr` 与 `a.` vssId）、`runs/simpleText` 名称解析、空/非法响应；
2. `chooseTrack`：自动源语言、避开目标语言、人工优先、显式 `sourceLang` 优先；
3. `parseTimedtext` json3：`segs` 合并、滚动 `aAppend`、空白事件跳过、缺失 `dDurationMs` 用下一 cue 起点补齐；
4. `parseTimedtext` srv3 `<p t d>`、srv1 `<text start dur>`（秒→毫秒）、WebVTT；实体解码、标签剥离；
5. `parseTimedtextQuery`：相对/绝对 URL、`kind=asr`、拒绝非 YouTube 域名和非 timedtext 路径；
6. `normalizeCueText` / `joinCueTexts`：空白折叠、中日文无空格与拉丁空格；
7. `segmentCues('asr')`：时间间隙 > 1.1s、句末标点、长度上限（220 字）在原始碎片边界断开，语义句覆盖的 cue 闭区间和起止时间精确；
8. `segmentCues('manual')`：600ms 间隙 / 180 字上限 / 近距离无标点碎片合并；
9. `splitByCharRatio`：按权重切分；拉丁单词边界不切断；空译文/单权重/空权重；
10. `buildDisplayCues`：只回填已翻译的句子、保留所有原始 `startMs/durationMs`、多 cue 句子的译文片段拼回整句；`findActiveCue` 边界/重叠/空隙（返回 null）；同语言直显；
11. 导出：SRT 编号/时间码/双语双顺序/仅译文/仅原文、VTT `WEBVTT` + 转义、ASS（`[Script Info]`、`[V4+ Styles]`、`{\c&HBBGGRR&}` 不同颜色双语两行、字号映射）、TXT 带/不带 `[HH:MM:SS]`、文件名 `标题_语言代码_双语/译文/原文.ext`、非法字符/长度限制；
12. `DeepSeekPrompts`：`purpose:'subtitle'` 的系统/用户提示词、字幕翻译要求、转义后的 `<video_title>`、25 个 `<p id>` 编号、单段 `<source>` 提示词、非字幕路径保持原协议；`deepSeekBatchLimit` 字幕 25 / 普通 20。

## Chrome 实机验证环境

- 真实已安装 **Google Chrome 159.0.8154.113**，`--headless=new --no-sandbox`，全新临时 profile；
  通过 CDP `Extensions.loadUnpacked` 加载 `dist/chrome-mv3`，未触碰日常浏览器 profile。
- 本地 HTTPS fixture（自签证书，Node `https`，随机端口）通过 Chrome
  `--host-resolver-rules="MAP www.youtube.com 127.0.0.1,…"` + `--ignore-certificate-errors` 映射为
  `https://www.youtube.com:<port>`（这样扩展内容脚本/主世界与 `host_permissions` 按真实 YouTube 域名匹配）。
  fixture 复刻 `.html5-video-player`、`#movie_player`、`.ytp-right-controls`、`.ytp-subtitles-button`、
  `.ytp-caption-window-container`、真实 30s 小视频；`player.getPlayerResponse/getVideoData/setOption` 与页面自身的
  `fetch`/`XMLHttpRequest` timedtext 请求均按 YouTube 行为模拟；`setOption` 通过“人工/自动”轨道参数请求带
  `pot=fixture` 的 timedtext。
- 本地 OpenAI 兼容 **DeepSeek mock**（仅测试假 Key，不是用户真实 Key）：解析字幕 XML 批量请求，返回
  `<t id="N">译文：原文</t>`；记录 system/user 提示词、批次大小、标题、耗时与取消/abort；默认 80ms 延迟，
  可经测试控制接口调到 1400ms 验证取消。通过 Options 页 `settings/update` 配置 `engine=deepseek`、
  `baseUrl=127.0.0.1`、`targetLang=zh-CN`、`siteRules.blacklist=['www.youtube.com']`（避免网页正文翻译对 mock
  请求产生噪声，字幕控制器不依赖站点规则）。

## 结果：Chrome fixture 主流程 65 项断言全部通过（`e2e-main`）

- **轨道与加载**：`VID1` 快照标题 `Fixture Lecture: AI & You`，3 条轨道（`en` 人工、`en` ASR 自动生成、`ja` 人工），
  默认选中 `.en` 人工；6 个原始 cue / 4 个语义句 / 译文 4 句；原始文本与 `startMs/durationMs` 与 fixture 完全一致。
  控制栏按钮 host 在 `.ytp-right-controls` 内；字幕层 host 在播放器内；原生 CC 容器 `display:none`；
  宿主 `<head>` 仍只有 fixture 原始 1 个 `<style>`（无扩展全局 CSS）。
  MAIN world 成功调用 `setOption`（`{lang:'en', chosen:'.en'}`）；页面自身发出带 `pot=fixture` 的 timedtext 请求，
  走 fetch 旁路捕获路径。
- **DeepSeek 字幕协议**：初始只产生 1 次 DeepSeek 请求（网页正文翻译已禁用）；请求带字幕专用 system 提示词
  （`你正在做视频字幕翻译…`）、`<video_title>Fixture Lecture: AI &amp; You</video_title>`、4 个按语义合并的
  `<p id="1..4">`；第 2 句由原始两句合并为 `Today we talk about how subtitle translation works.`，严格按 `t` 编号返回。
- **双语渲染与时间轴**：t=0.6s 显示 `Welcome to the lecture.` + `译文：Welcome to the lecture.`；t=1.6s / 2.8s
  在合并句的第 1/2 个原始碎片上分别显示按字符比例切出的译文片段；t=8.0s 到末句；t=6.8s（cue 间隙 6.6–7.0s）
  字幕层 `hidden=true`。默认样式 20px、白原文 `rgb(255,255,255)`、黄译文 `rgb(253,230,138)`、
  背景 `rgba(0,0,0,0.55)`、`--mit-bottom: 12%`，flex 方向 `column`（原文在上）。
- **菜单与开关**：点击「译」按钮打开 Shadow DOM 菜单，状态「双语字幕已就绪 · 4 句」，3 条轨道选项带
  `人工` / `自动生成` 标签，当前值 `.en`；默认导出内容 `bilingual-original`；下载按钮可用。
  菜单打开时给播放器加 `ytp-autohide` 会在 120ms 内被移除（菜单不会被 YouTube 自动隐藏）；关闭菜单后该 class
  留给 YouTube 自行管理（不会被移除）。开关关闭：快照 `enabled=false`、`cues=[]`、`status=idle`，字幕层 host
  移除，fixture 原生 CC `aria-pressed` 恢复为 false；开关打开：重新加载并翻译，mock 请求数仍为 1（IndexedDB 缓存命中）。
- **拖拽**：真实 CDP `Input.dispatchMouseEvent` 在字幕层中心 mousePressed → 上移 90px → mouseReleased；
  Options 读回 `youtube.offsetPercent` 从 12 变为 >14（in-memory 值），字幕层 `--mit-bottom` 与之一致，松手后持久化成功。
- **实时样式**：经 Options RPC 改 `subtitleOrder=translation-first`、`fontSize=26`、
  `originalColor=#22d3ee`、`translationColor=#f472b6`、`backgroundOpacity=0.25`；页内立即生效：
  `flexDirection: column-reverse`、26px、颜色 `rgb(34,211,238)` / `rgb(244,114,182)`、背景
  `rgba(0,0,0,0.25)`，DOM 顺序仍为原→译但视觉译文在上。
- **轨道切换 / ASR 断句**：切到 `a.en`：8 个原始无标点碎片合并为 2 个语义句
  （`so today we will see how the automatic captions get merged into full sentences`、`and then the translation is mapped back to every caption line`）；
  mock 收到 2 个 `<p>`；译文按 5+3 个碎片回填，拼接后与整句 `译文：…` 逐字符一致（忽略空白）；ASR 第一碎片处
  显示其译文片段；fixture `setOption` 收到 `kind:'asr'`。
  切到 `.ja`：fixture 只在**无 POT** 请求时返回日文轨道（带 POT 的页面请求返回空），验证 Background
  `youtube/timedtext` 受限代理路径；快照 `languageCode=ja`、2 cue、译文正确；mock 收到日文句子。
  再切回 `.en` 人工。
- **目标语言与缓存**：`targetLang` 从 `zh-CN` 改为 `en`（与轨道语言相同）后不发新 API 请求，译文逐条等于原文；
  改回 `zh-CN` 后从 IndexedDB 缓存重译（mock 请求数不变）。
- **播放器菜单导出（写盘校验）**：
  - `.srt` · 双语原上译下：文件名 `Fixture Lecture AI & You_zh-CN_双语.srt`，6 个块，编号 1–6，时间码精确到
    `00:00:00,000 --> 00:00:01,200` … `00:00:07,000 --> 00:00:08,200`，前两行原文/译文与预期一致；
  - `.ass` · 双语译上原下：`[Script Info]`、`[V4+ Styles]`，默认样式 `Noto Sans SC,56,&H008AE6FD`
    （译文颜色 #fde68a 转 BGR），首条对白 `译文：Welcome to the lecture.\N{\c&HFFFFFF&}Welcome to the lecture.{\r}`；
  - `.vtt` · 仅译文：`WEBVTT` 头，`00:00:00.000 --> 00:00:01.200`，文件只含 `译文：…` 行；
  - `.txt` · 双语 + 时间戳：`[00:00:00] Welcome to the lecture.` / `[00:00:00] 译文：…` …
  - `.txt` · 仅原文：文件名语言码 `en`、标签 `原文`，无 `译文：` 行；
  - 所有文件名中的 `: / " < > ? * | \` 等非法字符均被清洗，`标题_语言_标签.ext` 结构正确。
- **SPA 切视频与取消**：把 mock 延迟调到 1400ms，改 `targetLang=zh-TW` 发起新翻译（在途），此时在页面调用
  fixture `switchVideo('VID2')`（`history.pushState` + `yt-navigate-finish`/`yt-page-data-updated`）。
  快照变为 `VID2` / `Second Video: Mapping`，3 条 VID2 cue 全部翻译，旧视频 cue 与译文未残留；mock 记录 `aborted>=1`；
  字幕层重新挂载、URL 与标题更新，`<head>` 仍无扩展样式。
- **Shorts**：`switchVideo('SHORT1')` 后 URL 为 `/shorts/SHORT1`，单人工轨道 2 cue 翻译完成，字幕层显示正常。
- **25 句批处理**：`switchVideo('BATCH27')` → 27 句 27 个时间码原样保留；mock 依序收到 25 句 + 2 句两批
  （`Batch sentence number 1…25` / `26…27`），两批均带 `<video_title>Batch Test: Twenty Seven Lines</video_title>`
  与字幕 system 提示词；全部 27 条译文前缀 `译文：`。
- **XMLHttpRequest 旁路**：fixture `XHR1` 的轨道只用 `XMLHttpRequest` 请求 timedtext；切换后译文正确，
  mock 收到 2 句批处理请求，验证 `XMLHttpRequest.prototype.open` 包装与 `responseText` 读取路径。
- **清洁度**：全流程 fixture 页面无未捕获异常、无 console error；`<head>` style 数量始终为 1。

## 结果：Popup + Options 真实 UI 自动化 20 项断言全部通过（`e2e-ui`）

- **Options**：`#youtube` 直达渲染「YouTube 字幕」；实时预览可见；存在双语开关、原文在上/译文在上 radio、
  字号/背景透明度/垂直位置 3 个 range、原文/译文 2 个 color input；点击「译文在上」后后台设置落盘且预览顺序翻转；
  在 YouTube 页面加载时字幕层即为 `column-reverse`，播放器菜单默认导出 `bilingual-translation`；
  再在 Options 点击「原文在上」→ 广播到页面 → 字幕层变 `column`、预览恢复，证明 Options ↔ Content 实时同步；
  Options 开关关闭 → `enabled=false`、`cues=[]`、字幕层移除；打开 → 自动重载/翻译（缓存）恢复。
- **真实 Action Popup**：通过扩展 service worker 的 `chrome.action.openPopup()` 打开真实 `popup.html`（不是页面内模拟）；
  卡片正确读取当前 YouTube 标签页：标题 `Fixture Lecture: AI & You`、状态「双语字幕已就绪 · 4 句」、开关为开；
  默认内容 `bilingual-original`；改 TXT + 仅译文 + 时间戳并点击下载，落盘
  `Fixture Lecture AI & You_zh-CN_译文.txt`，首行 `[00:00:00] 译文：Welcome to the lecture.`；
  Popup 开关关闭 → 后台 `youtube.bilingualSubtitles=false`、快照清空、页内字幕层移除；再次打开 → 恢复「已就绪」状态。
- Options 与 YouTube 页无未捕获异常，YouTube 页面无 console error。

## 结果：真实 YouTube 实机冒烟 11 项断言通过（`e2e-real-youtube`）

对真实 `https://www.youtube.com/watch?v=dQw4w9WgXcQ&hl=en`（本机网络出站需强制 IPv4：系统 IPv6 到 YouTube 超时，
测试用 `--host-resolver-rules=MAP www.youtube.com <A 记录 IPv4>`；此前 Chrome 直连亦可正常加载）：

- 真实播放器正常加载；`ytInitialPlayerResponse` 有 **6 条真实轨道**：`de-DE`/`pt-BR`/`ja`/`es-419`/`en` 人工 +
  `en` 自动生成（中文界面显示「英语 (自动生成)」）。
- 插件控制 host 成功注入真实 `.ytp-right-controls`（Shadow DOM 按钮存在）；MAIN world 桥接把真实轨道与标题
  （`Rick Astley - Never Gonna Give You Up…`）传入 Content Script；控制器选中 `.en` 人工轨道并开始加载字幕；
  真实菜单列出全部 6 条轨道（人工/自动生成标签齐全），`head` 中没有扩展的 `--mit-*` / `data-mit-yt` 样式；
  原生 `.ytp-caption-window-container` 被内联隐藏（加载期间 `display:none`）。
- **无头环境限制**：真实 YouTube 对页面自身 timedtext 请求返回了 200 空响应（无 PO Token/自动化环境），Background
  代理同样为空，因此真实页面在本环境最终得到可读错误「未能获取字幕内容，请切换字幕轨道或稍后重试」，
  控制器随后释放原生 CC（`aria-pressed=false`）并卸载字幕层，不卡在 loading；全程无未捕获异常/console error。
  即真实 YouTube 的轨道读取/桥接/UI 注入已实测；完整的 timedtext 字幕内容→断句→翻译→渲染→导出链路由上述
  HTTPS fixture（含页面 POT 请求旁路、Background 无 POT 轨道、XHR、ASR、27 句批处理）逐项覆盖。
- 已知边界：真实 YouTube 同时存在人工与自动字幕的同一语言（如英语）时，`player.setOption('captions','track', …)`
  通常由 YouTube 自行选人工轨道；Background 直取路径可按 baseUrl 精确取指定轨道。真实浏览器中若页面自己的 CC
  能正常返回带 POT 的 timedtext，MAIN world 旁路会捕获其内容。
- 真实页面截图见 [`screenshots/youtube-real-smoke.png`](./screenshots/youtube-real-smoke.png)（字幕内容因上述限制未渲染）。

## 截图

- 本地 fixture 完整双语字幕 + 控制菜单 + 导出来源：[`screenshots/youtube-subtitles-player.png`](./screenshots/youtube-subtitles-player.png)
- Options「YouTube 字幕」分区与实时预览：[`screenshots/youtube-options.png`](./screenshots/youtube-options.png)
- 真实 YouTube 轨道读取/控制按钮注入 smoke：[`screenshots/youtube-real-smoke.png`](./screenshots/youtube-real-smoke.png)

## 安全 / 权限回归

- 翻译仍只走 Background `translation/translate`（`purpose:'subtitle'` + ≤500 字符标题校验）；Content Script 仍只拿
  `PublicSettings`（现包含非敏感的完整 `youtube` 样式字段）；公开通道 `sanitizePublicPatch` 增加对
  `subtitleOrder/fontSize/originalColor/translationColor/backgroundOpacity/offsetPercent` 的运行时白名单校验，
  `normalizeSettings` 对字号 12–48、透明度 0–1、位置 2–70%、#RRGGBB 颜色做归一化。
- `youtube/timedtext`：校验 sender 为 YouTube 页面 Content Script；只允许 `https://www.youtube.com`/`youtube.com`/`m.youtube.com`
  的 `/api/timedtext`（拒绝账号密码、`redirect:'error'`、20s 超时、4 MB 流式上限，强制 `fmt=json3`）。
- 所有注入字节（字幕文本、译文、标题）只用 `textContent` 写入 Shadow DOM；静态模板不含未可信数据；
  页面脚本伪造 `window.postMessage` 只能影响非可信字幕展示（结构校验 + baseUrl 后台域名白名单二次校验），
  不能读取任何密钥/配置。
- 未引入第三方统计/遥测/远程代码；CSP 保持 `'wasm-unsafe-eval'` 仅用于 PDF.js，未放宽 `'unsafe-eval'`。
