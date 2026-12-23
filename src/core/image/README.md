# 图片与漫画翻译模块（阶段 6，v0.4.1）

已实现两条可插拔识别管线 + 统一 Canvas 重排 + 内容脚本入口：

| 文件 | 职责 |
| --- | --- |
| `geometry.ts` | bbox 归一化/校验（0–1 或 0–100）、横竖排方向推断（CJK + 实际像素宽高比）、颜色解析、sRGB 相对亮度、对比文字/描边色选择、边缘颜色分桶主色/均值。 |
| `vision.ts` | 管线 A 提示词（严格 JSON 数组、bbox `[ymin,xmin,ymax,xmax]`、方向/颜色/原文/译文；漫画模式追加二次元口语与拟声词本地化要求）与响应解析（剥离代码块/前后缀、逐项校验、颜色/百分比 bbox 归一化、最多 200 块）。 |
| `ocr-blocks.ts` | Tesseract `blocks → paragraphs` 文字块提取（多行 CJK/拉丁拼接、低置信度过滤、像素 bbox、竖排判断）、像素块→归一化块转换。 |
| `text-layout.ts` | 横排贪心折行（CJK 逐字、拉丁按词、超长词拆分）、竖排按列（从右到左绘制顺序）、二分最大字号（最小 6px，由渲染器裁剪防溢出）。 |
| `renderer.ts` | `drawTranslatedImage`：将 Background 返回的无污染图片画到 Canvas → 采样 bbox 内缘主背景色（白底/深色/彩色）→ 扩展擦除 → 自动对比色 + 描边 → 横/竖排二分排版；原图不被修改。Canvas 最长边限制 2600px。 |
| `overlay-layer.ts` / `overlay-frame.ts` / `overlay-styles.ts` / `overlay-hover.ts` | 单一 Shadow DOM 图片 UI 层：fixed 精准跟随 `<img>` 的 Canvas 覆盖层、状态 pill（翻译中/错误）、悬停「原图」透视按钮、关闭按钮、悬停大图「译」按钮；rAF 更新位置、滚出视口隐藏、原图/译图全局对比 class。 |
| `manga-scanner.ts` | 悬停资格与漫画候选（>480×240 且 natural≥200×200、排除导航页脚/插件 UI）；IntersectionObserver（视口上下各 50% 根边距）+ MutationObserver/load/resize 350ms 防抖重扫；候选集不变不重建观察器。 |
| `dom-targets.ts` / `content-source.ts` | 右键 src 定位 `<img>`、页面批量收集（>150×150，最多 24 张）、可编辑目标判断；Content 侧仅把本地 `blob:`/`data:` 转成 data URL，http(s) 图片一律交给 Background 拉取。 |
| `controller.ts` | 图片/漫画控制器：悬停按钮、右键/批量入口、漫画懒加载与下一张预取、最多并发 2 的任务队列、`image/translate`/`image/cancel` 请求、关闭/关闭漫画模式时取消在途任务、强制横排与切换快捷键。 |

相关外部文件：

- `src/background/image-source.ts`：Background 拉取 http/https 图片（带页面 Referer、`credentials: include`、20s 超时、10 MB 上限、PNG/JPEG/WebP/GIF/BMP 魔数校验、`createImageBitmap` 尺寸）或接受 Content 提供的 data URL；输出无 CORS 污染的 data URL + 宽高。
- `src/background/image-vision.ts`：OpenAI Vision 兼容 `/chat/completions` 请求（image_url data URL）；`visionBaseUrl/ApiKey/Model` 留空时回退 DeepSeek 三项配置；90s 超时、`AbortSignal` 取消、可读 HTTP 错误。
- `src/background/offscreen-ocr.ts` + `entrypoints/offscreen/{index.html,main.ts}`：Chrome offscreen 文档运行 Tesseract.js（WASM 离线，workerPath/corePath/langPath 全来自扩展包），语言 eng/jpn/kor；FIFO 队列、取消时终止 worker、语言组合切换重建 worker、错误提示。
- `src/background/image-local-ocr.ts`：本地 HTTP OCR 后端适配器（Background POST `{localOcrUrl}/ocr` JSON，约定见 Options 提示与 `docs/ARCHITECTURE.md`）。
- `src/background/image-service.ts`：`image/translate` 总管线（抓图→Vision 或 OCR→三引擎翻译）与 `image/cancel`；漫画模式对 OCR 管线使用 `purpose:'manga'`（DeepSeek 提示词在 `engines/DeepSeekPrompts.ts`）。
- `src/background/image-menu.ts`：`contextMenus` 注册「翻译此图片」（onInstalled/onStartup），点击后通过 `TabMessageMap['image/translate-src']` 通知当前页内容脚本。
- `entrypoints/content/index.tsx`：所有 http/https 页面创建 ImageTranslationController、订阅 PublicSettings、注册 tab 请求；Popup `MangaModeCard`（漫画模式开关 + 「翻译本页图片」按钮，`image/translate-page`）与悬停「译」/右键「翻译此图片」入口已接入真实设置和控制器（v0.6.0 起无悬浮球）。
- `entrypoints/options/sections/ImageSection.tsx` + `components/ImagePipelineFields.tsx`：Options「图片与漫画」分区（Vision / 本地 OCR、Tesseract 语言、本地服务地址、强制横排）。
- `public/tesseract/`：离线 worker、core wasm wrapper（simd/relaxedsimd/lstm fallback）、eng/jpn/kor best_int 语言模型与许可；`manifest permissions` 增加 `contextMenus`、`offscreen`。
- `src/types/image.ts`：文字块/bbox/OCR/offscreen 消息类型；`messages.ts` 登记 `image/translate`、`image/cancel` 与 tab `image/translate-src`；`messaging.ts` 增加 offscreen 内部类型化通道。

验证记录：`docs/VERIFICATION-stage-6.md`（纯逻辑 + Chrome HTTPS fixture 全流程 + Tesseract 离线实测 + Popup/Options/右键页面菜单/无悬浮球页面控制）。
