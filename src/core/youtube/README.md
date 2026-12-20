# YouTube 双语字幕模块（阶段 5，v0.3.0）

已实现全链路，按职责拆分：

| 文件 | 职责 |
| --- | --- |
| `main-world.ts` / `main-hooks.ts` | MAIN world 入口：读取 `ytInitialPlayerResponse` / `player.getPlayerResponse()` 的全部 `captionTracks`（区分人工 / `kind=asr` 自动字幕）；包装 fetch / XHR 旁路读取页面自身 `/api/timedtext` 与 `/youtubei/v1/player` 响应（不发起额外请求）；调用 `setOption('captions','track',…)` 让页面加载字幕并响应释放指令。 |
| `bridge.ts` | MAIN world ↔ 隔离世界的 `window.postMessage` 消息结构、类型守卫与发送辅助；两个世界仅共享轨道/标题/timedtext 文本，不共享密钥。 |
| `tracks.ts` / `url.ts` / `player-dom.ts` | 解析播放器响应、轨道摘要、自动轨道选择（源语言优先、避开目标语言、人工优先）、watch/shorts/live 视频 ID 识别；优先定位 `#movie_player` / `#shorts-player` 中的当前播放器。 |
| `timedtext.ts` | 解析 json3（含 `aAppend` 滚动追加）、srv3/srv1 XML、WebVTT；从 `/api/timedtext` URL 读取 video/lang/asr。 |
| `segmenter.ts` / `timeline.ts` | ASR 按时间间隙（约 1.1s）、句末标点、长度上限合并为语义句；整句译文按各原始碎片源文字符权重拆分回 `tStartMs`/`dDurationMs`，并避开拉丁单词中间/组合符；按时间查找当前 cue。 |
| `translator.ts` | 每批 25 句顺序请求 Background `translation/translate`（`purpose:'subtitle'` + 视频标题），支持取消与错误回调；DeepSeek 专属提示词在 `engines/DeepSeekPrompts.ts`，XML 严格编号/逐段降级沿用阶段 2。 |
| `cue-loader.ts` | 并行尝试 Background 受限 `youtube/timedtext` 代理与页面 timedtext 捕获；首个可解析的非空 cue 胜出，7 秒超时/可选轨道错误可读。 |
| `subtitle-session-base.ts` / `subtitle-session.ts` / `subtitle-session-utils.ts` | 单视频会话：轨道选择、设置同步（开关/源/目标语言/引擎变化重译）、cue 加载、语义句/译文状态、空轨道/超时/失败状态。 |
| `controller.ts` | SPA 路由（`yt-navigate-finish` 等 + URL 轮询）、player-state 消息、Shadow DOM 挂载/卸载、状态订阅、拖拽位置写回、导出下载。 |
| `overlay.ts` / `overlay-styles.ts` / `native-captions.ts` | `.html5-video-player` 内 Shadow DOM 双语字幕层（rAF 读取 `video.currentTime`、顺序/字号/颜色/遮罩/拖拽）；原生 CC 通过内联 `display:none` 无损隐藏并响应播放器重建。 |
| `controls.ts` / `controls-dom.ts` / `controls-styles.ts` | `.ytp-right-controls` 内原生风格「译」按钮 + 菜单（开关、轨道选择、重试、格式/内容/时间戳/下载）；菜单打开时阻止 `ytp-autohide`；事件不冒泡到宿主。 |
| `export.ts` / `filename.ts` / `export-choices.ts` | SRT / VTT / ASS（双语两行不同颜色）/ TXT（可带时间戳）导出；内容组合双语（两种顺序）/仅译文/仅原文；文件名 `标题_语言代码_双语|译文|原文.ext` 并过滤非法字符。 |
| `status.ts` | 播放器菜单与 Popup 共用的中文状态文案。 |

相关外部文件：

- `entrypoints/youtube-main.content.ts`：`defineContentScript({ world: 'MAIN', runAt: 'document_start' })`。
- `entrypoints/content/index.tsx`：仅 YouTube 域名创建控制器并注册 `youtube/get-snapshot` 标签页请求。
- `src/background/youtube-timedtext.ts`：只代理 `https://*.youtube.com/api/timedtext`（拒绝凭据 URL/重定向、20 秒超时、4 MB 上限）。
- `src/types/youtube.ts`、`src/types/messages.ts`、`src/utils/messaging.ts`：消息/快照类型与 `sendTabMessage`/`onTabRequest`。
- `entrypoints/popup/components/YoutubeDownloadCard.tsx`、`entrypoints/options/sections/YoutubeSection.tsx`、`entrypoints/options/components/SubtitlePreview.tsx`。
- `src/utils/download.ts`：Blob 下载辅助（Popup 与 Content 共用）。

验证记录：`docs/VERIFICATION-stage-5.md`。已知边界：真实 YouTube 在无头/无 PO Token 环境可能返回空 timedtext（会显示可读错误并恢复原生 CC）；同时存在人工与自动字幕的语言在页面 `setOption` 路径下通常由 YouTube 自行选择人工字幕，Background 直取路径可精确取指定轨道。
