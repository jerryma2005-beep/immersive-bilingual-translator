# 阶段 6 图片与漫画翻译验证记录（2026-12-20，v0.4.0）

## 构建与静态检查

- `npm run typecheck`：通过（TypeScript strict）。
- `npm run build`：通过，WXT 输出 `dist/chrome-mv3`；manifest 版本 **0.4.0**，权限：
  `['storage', 'activeTab', 'contextMenus', 'offscreen']`。新增 `offscreen.html`、`public/tesseract/` 资源；
  content script 仍为隔离世界（`<all_urls>`, document_idle）+ YouTube MAIN world。
- 新增依赖：`tesseract.js@7.0.0`、`@tesseract.js-data/{eng,jpn,kor}@1.0.0`。离线资源：

  | 资源 | 来源 | 位置 |
  | --- | --- | --- |
  | `worker.min.js` | tesseract.js 7.0.0 | `public/tesseract/worker.min.js` |
  | `tesseract-core-{simd,relaxedsimd,lstm}-lstm.wasm.js` | tesseract.js-core | `public/tesseract/core/` |
  | `eng/jpn/kor.traineddata.gz`（4.0.0_best_int） | @tesseract.js-data 1.0.0（MIT） | `public/tesseract/lang/`（共约 6.5 MB） |
  | 许可/声明 | Apache-2.0 / MIT | `public/tesseract/{LICENSE-*,NOTICE.txt}` |

  全部 tesseract asset 随扩展打包；生产构建总大小约 27.9 MB。Tesseract worker 使用显式本地路径
  （`workerPath/corePath/langPath`、`workerBlobURL:false`），不访问任何 CDN。
- 所有新/改源文件 < 300 行，且本轮新增模块均已压到 < 250 行（最大 `image/controller.ts` 247 行、`image/overlay-layer.ts` 236 行）。
- 无 `any` / `@ts-ignore`；所有网络请求在 Background（offscreen 仅本地 OCR 计算，不联网）；未引入统计/遥测/远程代码。

## 纯逻辑断言（11 组，全部通过）

用 Vite/Rolldown 打包 Node 26 临时测试：

1. **geometry / bbox**：0–1 坐标、0–100 百分比、`[ymin,xmin,ymax,xmax]` 顺序交换修正、像素/NaN/过小 bbox 拒绝；
2. **颜色/亮度**：`#RGB`/`#RRGGBB` 解析、sRGB 相对亮度、浅底→深字白描边 / 深底→白字黑描边 / 橙色 #f59e0b→白字黑描边、边缘主色分桶与透明像素过滤、低主色占比退回均值；
3. **方向推断**：同一 bbox 在不同实际像素宽高比下，只有 CJK 且明显竖长才判 vertical；
4. **Vision 提示词**：严格 JSON 数组协议、bbox/颜色字段、目标语言、漫画模式才追加二次元口语/拟声词本地化；
5. **Vision 解析**：剥代码块/前后缀、百分比 bbox、交换上下界、颜色规范化、缺译文回退原文、缺 direction 按 bbox 推断、跳过非法项、最多 200 块；非法 JSON/非数组抛可读错误；
6. **OCR 文字块**：`blocks→paragraphs` 提取、多行拉丁加空格/CJK 无空格、`confidence < 30` 过滤、bbox 缺失用 lines 并集、blocks 为空时回退 `lines`、像素→归一化转换；
7. **文字排版**：拉丁按词折行、CJK 逐字折行、超长单词拆分、二分最大字号、竖排按列（每列字数/列宽约束）、宽度不足返回 null；
8. **DeepSeek 漫画提示词**：`purpose:'manga'` 批次（20 块）/单段提示词含“漫画/图片中的文字”“拟声词”“二次元”，XML `<p id>` 转义与协议严格；普通/字幕提示词不受影响；
9. **PublicSettings/公开补丁**：`image.visionApiKey/visionBaseUrl/visionModel` 不出现在公开配置；`forceHorizontal/mangaMode/toggleImageTranslation` 可通过公开白名单；嵌套私有字段被丢弃；非布尔 `forceHorizontal` 拒绝；
10. **默认值与归一化**：新增默认 `ocrBackend:'tesseract'`、`ocrLanguages:['eng','jpn','kor']`、`forceHorizontal:false`、`toggleImageTranslation:'Alt+I'`；非法 backend→默认、非法语言过滤且空集合回退全量、vision 字段 trim/非法 URL 清空、`localOcrUrl` 回退默认；
11. **设置兼容**：旧设置 merge + normalize 后新字段有合法默认值；`normalizeSettings` 对 `ocrBackend/ocrLanguages/forceHorizontal` 的边界校正。

## Chrome 实机验证环境

- 真实已安装 **Google Chrome 159.0.8154.113**，`--headless=new --no-sandbox`，全新临时 profile；
  CDP `Extensions.loadUnpacked` 加载 `dist/chrome-mv3`，未使用日常 profile。
- 本地 **HTTPS 图片 fixture**：自签证书 SAN `page.example.test` / `cdn.example.test`，经
  `--host-resolver-rules="MAP page.example.test 127.0.0.1, MAP cdn.example.test 127.0.0.1"` +
  `--ignore-certificate-errors` 映射到随机端口：
  - 页面 `https://page.example.test:<port>/general|manga|single-manga|ocr-page`；
  - 图片位于**跨域** `https://cdn.example.test:<port>/img/*.png`（900×600 信息图、800×1100×4 漫画页、
    900×320 英文 OCR 测试图、120×120 小图）；服务端记录 `Referer` 等请求头；
  - 信息图包含白底红字标题、深色面板黄字、橙色面板白字；漫画页包含白底圆角气泡红字「DOKI DOKI」与深色气泡「HELLO MANGA」，
    用于 Canvas 擦除/对比度像素级验证。
- 本地 **Vision + 本地 OCR mock**（HTTP `127.0.0.1:<port>`）：`/v1/chat/completions` 校验并记录
  `Authorization: Bearer mock-vision-key`、model、图片 data URL、提示词文本；按 fixture 图片精确匹配返回不同
  `blocks`（含归一化 bbox/方向/颜色）；`/ocr` 返回本地 OCR blocks；可配置延迟、非法 JSON、空数组、HTTP 500/503 与 abort 统计。
- 本地 **DeepSeek 兼容 mock**（阶段 5 同款，假 Key）：解析 `<p id>`/`<source>` 返回 `译文：<原文>`，记录 system/user、
  批次与 items；用于 OCR 管线的三引擎翻译、漫画提示词、缓存/取消验证。
- 通过 Options 页 `settings/update` 配置 `engine=deepseek`、`baseUrl=127.0.0.1`、`targetLang=zh-CN`、
  `siteRules.blacklist=['page.example.test']`（关闭该 fixture 页面的网页正文翻译，避免 mock 请求噪声；图片控制器独立于站点规则）。

## 结果：Chrome 图片主流程 41 项断言全部通过（`e2e-image-main`）

### 1. 悬停入口与 Background Vision 管线

- 页面加载后存在 Shadow DOM `<my-immersive-image-ui>`（无全局 `<style>` 注入，head style 数量不变）；初始无覆盖层/悬停按钮。
- 鼠标移到 120×120 小图上 **不**显示「译」按钮；移到 >150×150 信息图上，在图片右上角显示 30px 半透明「译」按钮。
- 通过真实 CDP 鼠标点击「译」→ Background 请求本地 Vision 端点：`model=vision-mock`、`Authorization: Bearer mock-vision-key`、
  图片为 `data:image/png;base64,...`、匹配 `infographic.png`；提示词包含 `翻译为简体中文`、bbox/JSON 协议且**不含**漫画模式指令。
- CDN 服务端记录到 Background 发起的跨域图片请求，`Referer` 以 `https://page.example.test:<port>/general` 开头
  （Background 同时设置 `headers.Referer` 与 `referrer`，验证防盗链场景可用）；`credentials: 'include'` 保留。
- 覆盖 Canvas 实际尺寸 `900×600`，其屏幕 rect 与 `<img>` rect 误差 <1.5px（固定定位精准贴合）；已有有效覆盖层时再次移入图片不显示「译」按钮。
- **像素级擦除/重排验证**（在页面主世界通过 open shadowRoot 读取 Canvas `getImageData`，因图片来自 Background data URL，Canvas 未被污染）：
  - 白底红字横幅：擦除后红色主字像素 `0`，白底占比 >55%，出现大量深色译文笔画（自动选择深字+白描边）；
  - 深色面板黄字：黄色原字像素 `0`，深色背景占比 >50%，出现浅色译文（自动选择白字+黑描边）；
  - 橙色面板白字：橙色背景仍占多数，出现浅色译文+深色描边（相对亮度 0.44 → 白字策略）。
- 原图透视：鼠标悬停覆盖层左上角「原图」按钮 → 覆盖层进入 `peek`，Canvas opacity 过渡到 `0`（透出未修改原图）；
  移开后恢复 `1`。快捷键 `Alt+I`（CDP 真实按键事件）切换 `show-original`：所有 Canvas opacity 0；再按一次恢复 1。
- 点击「×」关闭覆盖层后 frame 移除，悬停「译」按钮重新可用。

### 2. 右键菜单路径

- 通过 Options 页调用 `chrome.contextMenus.update('my-immersive-translate-image', {})` 返回成功 → Background 已在
  `runtime.onInstalled/onStartup` 注册「翻译此图片」（contexts: image）。
- 从扩展页向图片标签页发送与 Background 点击处理器相同的类型化 tab 请求
  `image/translate-src { srcUrl }`：Content Script 精确定位 `<img>` 并返回 `{handled:true}`，Background Vision 再次被调用，
  新覆盖层渲染成功。（原生右键菜单的 OS 弹层无法在无头 Chrome 中自动点选；菜单存在性与点击后的消息/内容链路均单独验证。）

### 3. 错误、空结果与取消

- Vision mock 返回非 JSON 文本 → 覆盖层 `is-error` pill 显示可读错误「Vision 返回内容中没有 JSON 数组」，不崩溃、不留下空白 Canvas；
  错误态允许悬停「译」按钮重试；关闭后重置 mock。
- 把 Vision mock 延迟设为 1500ms，点击翻译出现 loading overlay；确认 Vision 请求处于 pending 后点击「×」：
  Overlay 移除、Background `image/cancel` 中止请求，mock 记录该请求 `status: aborted`，等待超过原延迟后没有旧 frame 重新出现。
- Vision 管线完成后 DeepSeek 文本 mock 请求数仍为 0（确认 Vision 一体化管线不重复送文本翻译）。

### 4. 单张漫画：竖排/强制横排、深色气泡

- 单独漫画页（800×1100）：Vision mock 返回竖向气泡（bbox 实际像素约 260×400，译文含 CJK）与深色横向气泡。
  - 白底气泡：红字原像素 `0`、白底保持、深色竖排译文绘制；深色气泡：黄字原像素 `0`、深色背景保持、浅色译文+描边绘制；
  - 默认自动判断时 Canvas `toDataURL` 哈希 = A；关闭覆盖层 → Options/RPC 设 `forceHorizontal=true` → 重新翻译得到哈希 B；
    A≠B 且尺寸一致，证明强制横排确实改变竖排 CJK 布局（具体竖向列排算法另有纯逻辑组覆盖）；
  - 本页 `<head>` style 数量与初始一致，无全局样式泄漏。

### 5. 漫画模式：懒加载 / 预取下一张 / 滚动 / 开关

- `manga` fixture 4 张 600×825 漫画大图，页面布局（headless 视口 813）：`m1.top=60`、`m2.top=1385`、`m3.top=3110`、`m4.top=4635`。
  视口 + 50% rootMargin 底界约 1219，`m2` 初始不在观察带内。
- 关闭漫画模式打开页面 → 无任何 frame。通过设置打开 `mangaMode` 后：
  - 自动翻译 `m1` 并**预取下一张 `m2`**（`m2` 此时在视口外，frame 存在且 `display:none`）；`m3/m4` 尚未请求。
    该次 Vision 请求 matched 仅 `manga-1.png` 与 `manga-2.png` 各一次，无 3/4。
  - 滚动到 `m3` 附近 → IntersectionObserver 触发 `m3` 翻译并预取 `m4`；两者 frame 均 ready，`m3` 覆盖层与
    滚动后的图片 rect 对齐误差 <1.5px；
  - `Alt+I` 可把全部漫画覆盖层切回原图视图，再按恢复译图；
  - 关闭漫画模式：所有覆盖层立即移除，继续滚动并等待 700ms 无新增 Vision 请求（扫描器停止/无在途任务）；
  - 再次打开漫画模式：当前视口附近的 `m4` 自动重新翻译就绪；
  - 所有漫画页面 `<head>` style 数量保持 baseline；全流程无未捕获异常/console error。

## 结果：OCR 管线 + Options/Popup/FloatingBall UI 24 项断言全部通过（`e2e-image-ocr-ui`）

### 1. 内置离线 Tesseract.js（offscreen）

- 设置 `pipeline=local-ocr, ocrBackend=tesseract, ocrLanguages=['eng']`，打开 900×320 英文 OCR 图片页，悬停「译」：
  - 约 **457ms** 内覆盖层 ready，Canvas 900×320；PDF 之外的 Canvas 文本区域由 Tesseract 识别；
  - DeepSeek mock 收到请求，user 文本包含 `HELLO LOCAL OCR` 与 `SECOND LINE HERE`（实际识别结果为
    `HELLO LOCAL OCR SECOND LINE HERE`），系统提示词为普通翻译提示词（非漫画），最终覆盖层显示 `译文：…`；
  - Vision endpoint 调用数为 0；`chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']})` 返回 ≥1，确认 OCR 在 offscreen 文档执行；
  - 额外探针：把 `ocrLanguages` 设为 `['jpn','kor']`，同一流程成功加载随包 jpn/kor `.traineddata.gz` 并完成识别/重绘（未访问 CDN），
    验证三语言模型可离线加载；合成图识别质量不代表真实漫画竖排效果。
- 另以探针验证 tesseract.js worker `workerBlobURL:false` + 本地 `corePath/langPath` 在 Chrome 扩展 CSP
  (`script-src 'self' 'wasm-unsafe-eval'`) 下无需放宽 `unsafe-eval`。

### 2. 本地 HTTP OCR 后端

- 设置 `ocrBackend=local, localOcrUrl=http://127.0.0.1:<mock>/`，触发同一图片：
  Background POST `/ocr`，mock 记录 `mimeType:image/png, width:900, height:320, languages:['eng'], manga:false`，
  以及完整 `image` base64（长度 >1000）；返回的两个 blocks 经 DeepSeek 文本翻译（XML `<p>` 批量）后覆盖层 ready，
  translations 包含 `LOCAL OCR BUBBLE ONE/TWO`。
- 把 mock 切到 HTTP 503 模式后触发 → 覆盖层错误 pill 明确显示「本地 OCR 服务返回 HTTP 503」，可读且可恢复。
- 漫画模式 + 本地 OCR：打开 `manga` 页并开启 manga 模式；mock 收到 `manga:true`，返回带 `MANGA OCR BUBBLE…` 的文本；
  DeepSeek mock 的 system 包含「漫画/图片中的文字」「拟声词」「二次元」，user 包含 `拟声词` 与
  `MANGA OCR BUBBLE ONE` → 确认漫画模式自动注入二次元口语/拟声词翻译提示词；第一页覆盖层渲染成功。
- Windows/macOS 非法文件名无关；本地后端契约（POST `/ocr` JSON）见 `docs/ARCHITECTURE.md` 与 Options 提示。

### 3. Options「图片与漫画」分区

- 直达 `options.html#image`：h1「图片与漫画」、两条管线 radio（Vision / 本地 OCR）、强制横排 switch。
- 当前 local 后端时：`本地 OCR 来源` SegmentedControl 两项 + 本地服务 URL 输入框；点击「内置离线 Tesseract.js」→ 后台设置
  `ocrBackend='tesseract'`、URL 输入消失、出现 English/日本語/한국어 三个语言芯片；初始只选 `eng`。
- 点击「日本語」→ 设置 `ocrLanguages=['eng','jpn']`；再点取消 → `['eng']`；持久化正常。
- 点击「管线 A · 多模态 Vision」→ 设置 `pipeline='vision'`，页面出现 Vision API Base URL / Model / API Key 三个字段。
- 点击「漫画译文强制横排」switch → 设置 `forceHorizontal` 翻转并落盘，再点恢复。
- Options 分区与实时预览截图见 [`screenshots/options-image.png`](./screenshots/options-image.png)。

### 4. 真实 Action Popup 与 FloatingBall 面板

- 通过扩展 service worker 的 `chrome.action.openPopup()` 打开真实 `popup.html`（headless 下为 action popup target）：
  - 显示「图片与漫画」卡片（`data-popup-manga-card`），文案含「开启当前页漫画翻译模式」，switch 初始 false；
  - 点击 switch → `settings.image.mangaMode=true`，页面 m1 自动翻译 ready，Popup switch 反映 true；
  - 再点击 → false，覆盖层全部移除（扫描停止）。
- 在页面 WXT Shadow Root 中打开悬浮球控制面板，点击「漫画模式」按钮 → `settings.image.mangaMode` 从 false→true→false，
  覆盖层随之出现/移除；点击「翻译本页图片」→ 页面 4 张大图依次进入队列（并发 2），最终 m4 覆盖层 ready。
- OCR/UI 全流程 fixture 页面无未捕获异常/console error。

## 安全 / 权限回归

- ** Background-only 网络**：Content Script 仅把 `http(s)` 图片 URL 交给 Background；`blob:`/`data:` 仅做本页本地
  `FileReader` 转换，不访问外部网络。Background `image/translate` 仅接受普通网页 Content Script
  （`sender.tab.id` + http/https page URL），其他上下文 `FORBIDDEN`。
- **图片取件限制**：http/https only、拒绝带账号密码的 URL、最长 4096 字符 URL、20 秒超时、10 MB 流式上限、
  content-type 拒绝 HTML、按魔数仅接受 PNG/JPEG/WebP/GIF/BMP（拒绝 SVG/HTML 等主动内容）；输出 data URL 交给 Canvas，
  因为 data URL 同源不污染，无需 CORS 权限绕过。E2E 已确认跨域 CDN 图片可绘制且 `getImageData` 可读，Referer 正确携带。
- **Offscreen OCR 隔离**：仅在 Background 收到 `image/translate` 时才创建 offscreen 文档；worker/语言模型路径全部限定在
  `chrome-extension://<id>/tesseract/…`；offscreen 内部消息 channel 仅接受 `sender.id === 扩展 id` 且
  `sender.url/origin` 为扩展源的上下文（拒绝普通网页 Content Script 直接发送）；OCR 文本不回写页面/不写日志。
- **密钥**：Vision Base URL / Model / API Key 仍只存在私有 `Settings` 与 `chrome.storage.local`；`PublicSettings.image`
  只下发 `mangaMode` 和 `forceHorizontal`；`sanitizePublicPatch` 忽略任何私有嵌套字段。Vision 请求仅 Background 发起，
  Authorization 只发往用户配置的端点，日志/错误信息不回显 Key（401/403 只提示检查 Key）。
- **DOM 安全**：所有图片/漫画 UI 在 Shadow DOM（`<my-immersive-image-ui>`），动态状态/错误文字使用 `textContent`；
  只向 Canvas 绘制数据，不把模型输出写 innerHTML。宿主 `<head>` style 数量在 E2E 中前后一致。
- **取消/清理**：`image/cancel` 中止 fetch/Vision（mock 验证 aborted）、调用 `engineManager.cancel` 取消 OCR 文本翻译、
  向 offscreen 发送 `ocr/cancel`（终止 worker，下次重建）；关闭覆盖层/漫画模式/页面时清理队列、frame、rAF 与观察器。
- **CSP**：保持 `script-src 'self' 'wasm-unsafe-eval'; object-src 'self'`，未添加 `'unsafe-eval'`、未加远程脚本；
  新权限仅 `contextMenus`、`offscreen`（均为 Chrome 原生用途权限，未申请 downloads/tabs）。

## 已知边界

- **Ocr 质量**：Tesseract 对竖排日文/复杂漫画气泡的 OCR 质量取决于训练数据与原图清晰度（生产默认推荐管线 A Vision）；
  管线 B 适合清晰印刷文本或配合本地专用 OCR 服务。`jpn/kor` 模型已验证可离线加载，但未对真实漫画整页做大规模质量评估。
- **本地 OCR 后端协议**：插件实现的是通用 JSON 契约（`POST {localOcrUrl}/ocr`）；PaddleOCR / manga-image-translator
  若接口不同，需要用户或本地服务提供一层小适配器（UI hint 与 ARCHITECTURE 均给出请求/响应形状）。
- **Canvas 对齐**：覆盖层按 `<img>` 的渲染盒（getBoundingClientRect）对齐，适用于默认 `object-fit: fill` 的常见图片/漫画；
  使用 `object-fit: contain/cover` 出现留白或裁切时，文字块坐标需按 content box 再映射（当前未实现）。
- **Vision 输入**：直接发送原始规范化图片 data URL（≤10 MB），未在客户端缩放/压缩；不同 OpenAI 兼容端点对
  `image_url` Data URL 的支持可能存在差异，需使用支持视觉输入的模型。Vision 结果未做持久化缓存（重复翻译会重新请求），
  OCR 文本翻译仍命中阶段 2 的 EngineManager 缓存。
- **右键菜单**：原生 OS 菜单的实际点击自动化受限；本验证覆盖菜单注册成功、以及点击后的 `image/translate-src` →
  Content Script → Background Vision → Canvas 全链路（其余交互不依赖该菜单）。

## 截图

- 信息图翻译覆盖层（白底横幅/深色面板/橙色面板、原图透视+关闭按钮）：[`screenshots/image-infographic-translated.png`](./screenshots/image-infographic-translated.png)
- 漫画模式自动翻译（部分可见第 1 页 + 预取下一页，竖排 CJK/深色气泡）：[`screenshots/image-manga-translated.png`](./screenshots/image-manga-translated.png)
- Options「图片与漫画」分区：[`screenshots/options-image.png`](./screenshots/options-image.png)

## v0.4.1 修复验证（2026-12-20）

用户反馈打开图片/漫画翻译后，Chrome 扩展错误页出现：
`Canvas2D: Multiple readback operations using getImageData are faster with the willReadFrequently attribute set to true.`

- **定位**：`src/core/image/renderer.ts` 的 `drawTranslatedImage` 在可见覆盖层 Canvas 上用默认 2D 上下文创建
  绘图上下文，随后每个文字块都调用 `getImageData` 采样背景色，触发 Chrome 的 Canvas2D 回读性能警告
  （不是功能性异常，`chrome://extensions` 的「错误」页会把 warning 一并列出）。
- **修复**：创建该上下文时显式传入 `getContext('2d', { willReadFrequently: true })`；绘制逻辑与结果不变。
- **回归**：`npm run typecheck`、`npm run build` 通过；阶段 6 主流程测试新增 CDP `Log.entryAdded` 监听，
  断言未再捕获 `Canvas2D / willReadFrequently / getImageData` 警告，主流程 42 项通过；
  OCR + Options/Popup/FloatingBall 24 项、纯逻辑 11 组全部通过。

## v0.4.2 默认不自动翻译 + 悬浮球 rem 隔离验证（2026-12-23）

- **站点默认策略**：`DEFAULT_SETTINGS` 升至 `version: 2`，`siteRules` 默认由 `blacklist + []` 改为 `whitelist + []`；
  `normalizeSettings` 将旧 v1 的默认配置（`blacklist + []`）一次性迁移为 `whitelist + []`，已有非空规则保持原样。
  - Chrome fixture 实测（`fix-default-and-ball.mjs` 12 项）：全新配置 `version=2 / whitelist / list=[]`；打开普通 HTTPS 页面等待后
    `.my-immersive-trans` 为 0、mock LLM 请求为 0（默认不自动翻译）；在悬浮球面板打开「双语翻译」开关后，
    `siteRules.list` 写入当前 hostname，mock 收到请求并出现译文；更新引擎配置不会重置站点默认。
  - 悬浮球面板在站点未启用时显示「此站点尚未启用翻译 · 打开右侧开关后在本站启用」，开关可点击；Popup 当前网站开关同样适用。
    Options → 网站规则仍可手动切换黑名单/白名单。
- **悬浮球巨大化**：根因是注入 Shadow DOM 的 Tailwind 使用 `rem`，而 rem 相对宿主页面 `<html>` 根字号；OPPO 站点把根字号设为
  100px，导致 `h-12 w-12` 的 3rem 变成 300px。修复：新增 `scripts/postcss-rem-to-px.cjs` 与 `postcss.config.cjs` 插件链，
  构建时把生成 CSS 中所有 rem 换算为 px（1rem=16px），并把控制面板内联 `calc(100vw - 2.5rem)` 改为 px；
  `dist` 中 content-scripts/assets/chunks 已无残留 `<数字>rem`。
  - Chrome fixture（页面 `document.documentElement.style.fontSize='100px'`）：悬浮球仍为 **48×48**、图标 21×21、右下边距 20px；
    打开控制面板为 **318×451**（正常尺寸），可点击开关启用当前网站；启用翻译后关闭面板，悬浮球仍为 48×48。
- **回归**：typecheck/build 通过；stage 6 纯逻辑 12 组（新增默认白名单/迁移断言）、主流程 42 项、OCR+Options/Popup/FloatingBall 24 项全部通过；
  另回归阶段 5 主流程 65 项、Popup+Options UI 20 项、纯逻辑 12 组全部通过。

## v0.4.3 旧黑名单迁移修复 + Google 429 可读错误（2026-12-23）

- 用户反馈 v0.4.2 后新网站仍会自动翻译：原因是 v0.4.2 迁移只处理 `blacklist + []`；若老用户黑名单中有自定义排除项，
  仍保持黑名单模式，因此未列出的新网站继续自动翻译。修复：`DEFAULT_SETTINGS.version=3`，`normalizeSettings` 对所有
  `version < 3` 且 `siteRules.mode='blacklist'` 的配置统一改为 `whitelist + []`（旧排除项不能反向变成允许项）；
  已是白名单的配置保持不变；v3 以后用户主动切回黑名单则保持。Chrome fixture 验证默认 `version=3 / whitelist / []`，
  首访不请求、不显示译文；悬浮球面板开关可把 host 写入白名单并开始翻译（12 项通过）。
- Google 免费翻译接口 429：使用当前 macOS 系统代理直接用 curl 访问 `translate.googleapis.com/translate_a/single`
  （含 `dj=1`、无/有 Chrome UA）、`translate.google.com/translate_a/single`、`clients5.google.com/translate_a/t?client=dict-chrome-ex`
  均返回 **HTTP 429 / 302→Sorry 页面**（同一出口 IP 被 Google 限流），不是插件参数错误；请求本身格式与 URL 参数无误。
  代码改进：`GoogleEngine` 在免费接口 429 时不再把 Google 的 HTML 原文拼进错误，而是给出可读提示
  「Google 免费翻译接口暂时被限制（HTTP 429）。请稍后重试、切换网络或代理节点，或改用 Microsoft / DeepSeek、Google Cloud 官方 Key 模式。」
  `http.ts` 对其他非 JSON HTML 错误页只保留标题摘要（如 `Sorry...`），不泄漏大段 HTML；429 仍按现有 3 次指数退避重试。
  纯逻辑测试用 mock fetch 验证了 429/HTML 错误的消息摘要化（13 组全部通过）。
- 回归：typecheck/build 通过；阶段 6 主流程 42 项、OCR+Options/Popup/FloatingBall 24 项、纯逻辑 13 组通过。

## v0.4.4 YouTube 双语字幕默认关闭（2026-12-23）

- 用户要求把「是否执行 YouTube 双语翻译」交给用户选择：`DEFAULT_SETTINGS.youtube.bilingualSubtitles` 默认由 `true` 改为 `false`；
  `Settings.version=4`，`normalizeSettings` 对 `version < 4` 的配置一次性将 `bilingualSubtitles=false`（旧默认无法区分主动开启，
  升级后由用户重新选择）。用户可在 Options →「YouTube 字幕」、Popup 的字幕卡片或播放器右下角「译」菜单显式开启；
  关闭状态不读取/翻译字幕、不显示双语字幕层。`Settings.version=4` 下用户开启后会持久保存。
- 文字/设置相关纯逻辑断言已覆盖默认 false、v3→v4 迁移和 v4 显式 true 保留；Chrome YouTube fixture 实测默认不产生翻译请求，
  显式开启后恢复正常翻译链路（见 `docs/VERIFICATION-stage-5.md` 回归测试与新增 probe）。
- 该版本还包含 v0.4.3 的旧黑名单→白名单统一迁移与 Google 429 可读错误提示。

## v0.5.0 取消网站黑白名单，改为每次访问手动开启当前页翻译（2026-12-23）

- 设计变更：删除用户侧网站规则网络/存储/UI —— `SiteRuleMode/SiteRuleSettings/siteRules` 设置与公开投影、`isSiteRuleMode`、
  `normalizeSiteRule/isHostAllowed/setHostEnabled`（`src/utils/site.ts`）、Options「网站规则」分区（`SitesSection` + `HostListEditor`）、
  Popup 的「当前网站」开关（`SiteToggleCard`）全部移除；公开补丁不再接受 `siteRules`。
  注意保留 `src/core/dom/site-rules.ts` 的“站点特定 DOM 提取规则”（与用户黑白名单无关）。
- 默认行为：`usePageSessionStore.enabled` 默认 `false`；每次打开/刷新网页都不发翻译请求、不显示译文。
  用户在悬浮球面板打开「双语翻译」开关或按 `Alt+A`（或 `Alt+W` 整页）手动开启当前页面；
  开关只存于内容脚本内存，不写入 `chrome.storage`，不按 hostname 记忆。`Settings.version=5`：旧存储中的 `siteRules`
  在 merge 时自动丢弃；`version < 4` 仍迁移 `youtube.bilingualSubtitles=false`（YouTube 双语字幕默认关闭）。
- Chrome fixture 验证（`manual-only.mjs` 11 项）：全新设置 `version=5` 无 `siteRules` 字段、Options 不含网站规则/黑白名单文案、
  `settings/update` 不会写回 siteRules；首访默认不翻译且无翻译请求；悬浮球在 `html font-size:100px` 页面仍为 48×48、
  面板仍为 318px 宽；面板开关可手动翻译且设置对象前后完全一致（不持久化）；刷新同一网站后再次默认关闭且无新增请求；
  `Alt+A` 同样可手动开启当前页翻译。另验证 Popup 显示「网页翻译默认关闭」提示、无当前网站开关/黑白名单文案、保留引擎/PDF/显示模式入口（3 项）。
- 回归：typecheck/build 通过；stage 6 主流程 42 项、OCR+Options/Popup/FloatingBall 24 项、纯逻辑 13 组、
  YouTube 默认关闭 7 项；stage 5 主流程 65 项、Popup+Options UI 20 项、纯逻辑 12 组在显式开启字幕配置下全部通过。

## v0.6.0 移除悬浮球：Popup 手动翻译 / 右键翻译页面（2026-12-23）

- 按建议移除常驻网页 UI：删除 `entrypoints/content/{FloatingBall.tsx,style.css,components/,hooks/}`；
  Content Script 改为无 UI 的页面运行时，仍订阅公共设置广播（`subscribePublicSettings`）并同步 `TranslationController` /
  YouTube / 图片控制器；`usePageSessionStore.enabled` 默认 false。右键菜单新增「翻译此页面 / 恢复原文」，
  Popup 新增 `PageTranslationCard`（读取 `translation/get-page-state`，每秒刷新进度；按钮发送
  `translation/set-page-enabled` 在「翻译当前页 / 恢复原文」间切换）；`image/translate-page` 让 Popup 漫画卡片的
  「翻译本页图片」按钮继续可用（原悬浮球入口）。
- Chrome fixture 实测（`manual-page-controls.mjs` 17 项）：首访无 `my-immersive-root` 宿主/悬浮按钮、不翻译、无翻译请求；
  真实 action popup 显示「网页翻译」卡片和「翻译当前页」按钮，写无站点开关/黑白名单；点击后当前页出现译文且
  `settings` 对象完全不变（无 siteRules）；「恢复原文」关闭当前页会话；刷新同一站点默认再次关闭且无请求；
  Background 同时注册页面/图片右键菜单，`translation/toggle-page` 页面消息可切换并渲染译文；`Alt+A` 可从默认关闭手动开启；
  全过程无 `my-immersive-root` 注入，宿主 `<head>` style 数量不变，无未捕获异常/console error。
- 回归：typecheck/build 通过；纯逻辑 13 组、手动翻译会话 17 项、阶段 6 图片主流程 42 项、OCR+Options/Popup/FloatingBall 24 项
  （原悬浮球步骤改为 Popup「翻译本页图片」测试并断言不存在 `my-immersive-root`）、YouTube 默认关闭 7 项、阶段 5 主流程 65 项、
  Popup+Options UI 20 项、阶段 5 纯逻辑 12 组全部通过。
