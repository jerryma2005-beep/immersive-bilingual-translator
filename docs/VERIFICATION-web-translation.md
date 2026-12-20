# v0.2.0 网页双语翻译验证记录

验证时间：2026-12-20（Asia/Shanghai）

## 构建

- `npm run typecheck`：通过（TypeScript strict）
- `npm run build`：通过，输出 `dist/chrome-mv3`（v0.2.0）
- 所有 `entrypoints/` 与 `src/` 的 TS/TSX 文件均 ≤ 300 行

## 实机环境

- Chrome for Testing 159.0.8154.112，全新临时 profile，未触碰用户浏览器数据
- 本地测试页：`http://127.0.0.1:8765/index.html`（普通文章）、`tall.html`（长页懒加载）、
  `https://www.reddit.com:8443/reddit-fixture.html`（通过 `--host-resolver-rules` 映射到本地 HTTPS 的 Reddit 结构 fixture）
- 本地 OpenAI 兼容 mock：`http://127.0.0.1:9800/v1/chat/completions`（用于 DeepSeek 协议/缓存/重试验证）

## 结果

### 1. Google 免费接口（真实网络）

- 普通文章自动翻译出 **10 个可见 `<font class="my-immersive-trans">` 节点**（h1 / p / ul li / blockquote / 卡片 div），
  译文按原文段落位置显示，标题/列表/引用均正常。
- `<pre><code>` 代码块、页面 header 的导航未被翻译；原文的链接、加粗文本仍保持可点击。
- 切到 `translated`（仅译文）时原文 h1 / p 变为 `display:none`，切回 `bilingual` 后恢复。
- 切换到 `bar` 主题 + `#d97706` + 18px 后，译文计算样式为 `border-left: 3px`、`rgb(217, 119, 6)`、`18px`。
- 通过悬浮球开关关闭后 10 个译文节点全部隐藏，原文恢复；再次打开全部立即恢复（缓存/内存保留）。
- 暂停/继续状态与面板文案同步；`Alt+A` 使用物理键 `KeyA` + Alt 合成事件测试，两次切换分别隐藏/显示 10 个译文。

### 2. 视口懒加载与动态内容

- 长页总高 16971px、视口高 857px、40 个段落：
  - 初始仅翻译可视区 ±1 屏内段落（前 4 个 p 及附近标题/章节，共 9 个节点），第 40 段未翻译；
  - `scrollTo(bottom)` 后翻译了最后 4 个 p（索引 37–40），总数 17；
  - 顶部已翻译结果保留，说明按需加载而非整页请求。
- 在活动页面 `main.appendChild` 新段落，约 1 秒内自动出现译文节点（MutationObserver 260ms 防抖 + IO 懒加载）。

### 3. Reddit 站点规则（本地 Reddit 结构 fixture）

- URL 主机为 `www.reddit.com`，扩展命中 Reddit 规则。
- 9 个译文节点精准对应：帖子 h1 标题、帖子正文 2 段、列表 2 项、blockquote、一级评论 2 段、嵌套评论 1 段。
- 未翻译：`u/alice_reader` / `u/bob_builder` / `u/carol` 用户名、`r/programming` 导航、
  `Share this post` / `Reply` / `Give award` 按钮、Discussion flair、`pre/code` 代码、
  侧栏 Related communities。
- 行内 `<a>` / `<strong>` 原始节点保持不动；译文为独立节点。列表项译文在 `<li>` 内，引用译文紧随 blockquote。
- 说明：Reddit 真实站点在无登录无头 Chrome 中触发 “Prove your humanity” 验证，未完成真实 Reddit 线上检查；
  规则验证基于与当前 shreddit / 旧版结构对应的本地 fixture。用户登录的正式 Chrome 里需点扩展「重新加载」后刷新 Reddit。

### 4. Microsoft 免费接口（真实网络）

- Options「测试连接与延迟」按钮实测返回：`Microsoft Edge 免 Key 翻译连接成功 · 171 ms`（Google 为 280 ms）。
- 旧 `https://edge.microsoft.com/translate/auth` 实测 404；实现已改用
  `https://edge.microsoft.com/translate/translatetext`，请求体为裸字符串数组，转义 `<>&` 并在返回后解码实体。
- 在页面中切换引擎 Google → Microsoft：10 个节点全部以 `data-mit-engine="microsoft"` 重译并显示，
  语义/排版正常；再切回 Google 正常（命中缓存）。
- Azure 模式保留官方 Key + Region 逻辑，但本次没有 Azure 凭据，未做真实联网验证。

### 5. DeepSeek + EngineManager（本地 OpenAI 兼容 mock；无真实 API Key）

共 **21 项断言全部通过**：

- 3 段文本以 `<p id="1">…</p>` 编号发送，模型返回对应 XML：结果顺序 100% 一致；
- 同一批再请求：`cacheHits=3`，mock 请求数不增加（IndexedDB/Dexie 缓存生效）；
- 25 段文本自动拆成 20+5 两批，25 段译文顺序与原文一一对应；
- 故意让 mock 漏掉第 2 段 → 检测到数量不匹配后自动逐段重试（1 次失败 batch + 3 次 single），
  3 段结果正确且随后命中缓存；
- mock 先返回一次 429：EngineManager 按 Retry-After/退避重试后成功，统计恰好 2 次请求；
- `engine/test` for DeepSeek 返回 `{ ok: true, detail: 'DeepSeek 连接成功（deepseek-v4.1-flash-1214）' }`；
- 说明：没有用户真实 DeepSeek API Key，因此实际 deepseek.com 账号/模型可用性未验证；默认模型名来自官网当前展示值。

### 6. 悬浮球拖拽

- 通过 CDP 真实 `mousePressed → mouseMoved×6 → mouseReleased`：
  `right/bottom` 从 `20px/20px` 变为 `200px/140px`，元素位置随之移动；
- 拖拽后没有误触打开面板；随后单击打开控制面板，面板定位为 `right:200px; bottom:196px`（保持 8px 间距）；
- 控制面板在拖动/点击后渲染进度（如“已翻译 10 段”），原有 Shadow DOM 隔离仍成立（宿主 `<head>` 无新增 style）。

## 已知边界

- 真正 Reddit 登录态页面的 DOM 与本地 fixture 可能略有差异；用户升级并刷新后若仍不翻译，
  需要查看该页面的实际 DOM/错误信息继续微调站点规则。
- Alt+W 强制整页与修饰键悬停单段翻译未接线（Options 中已标注）。
- PDF、YouTube、图片/漫画 OCR 与重绘仍是后续阶段。

## v0.2.1 增补（2026-12-20）：DeepSeek 模型 ID 修正

- 核对 DeepSeek 官方 API 文档（`api-docs.deepseek.com/zh-cn/` 与更新日志）：
  - `deepseek-flash` 是官方 API 模型名，当前始终指向 **DeepSeek-V4.1-Flash-1214**；
  - 另有 `deepseek-v4-pro`；旧 `deepseek-v4-flash` 仍可调用但只是暂时路由到 V4.1 Flash；
  - `deepseek-chat` / `deepseek-reasoner` 已于 2026-07-24 停用；
  - `deepseek-v4.1-flash-1214` 是**模型版本名**，不是 DeepSeek 官方 API 的调用 ID（上一版误将其作为默认 Model）。
- 修复：
  - 默认 Model 改为 `deepseek-flash`；Options 预设改为 `deepseek-flash` / `deepseek-v4-pro` / `deepseek-v4-flash`；
  - 对 Base URL 仍为 `https://api.deepseek.com` 的旧配置，旧的 `deepseek-v4.1-flash-1214`、`deepseek-v4.1-flash-1017`、
    `deepseek-chat`、`deepseek-reasoner` 自动迁移为 `deepseek-flash`；自定义 Base URL 保持原值不动；
  - Model 校验失败（HTTP 400/404 且含 model）时提示官方当前可用模型。
- 验证（Chrome for Testing 临时 profile + 本地 OpenAI 兼容 mock）：
  - 新 profile 默认存储为 `model: deepseek-flash`，Options 输入框与预设、提示文字正确；
  - 旧快照名 / `deepseek-chat` 通过 `settings/update` 后返回 `deepseek-flash`；
  - 自定义 Base URL 下 `deepseek-v4.1-flash-1214` 与官方 `deepseek-v4-pro` 均保持原值；
  - DeepSeek mock 测试 21 项全部通过（XML 批量、顺序、缓存、格式异常降级、429 重试、连接测试）。
- 说明：当时（v0.2.1 修正后）仍无用户真实 DeepSeek API Key，未由开发侧进行真实官方线上调用；需用户在 Options 点「测试连接与延迟」确认账号权限。

## v0.2.1 真实官方 API 验证（2026-12-20，用户实测反馈）

- 用户已将插件更新到 **v0.2.1**，并确认 **DeepSeek 官方 API 的翻译功能可以正常工作**。
- 该结论来自用户本机真实 Key 的实际使用，非本地 mock；开发侧未读取或记录用户的 API Key 与请求内容。
- 以上 mock 测试记录保留，作为协议、缓存、降级与重试逻辑的回归依据。
- 开发侧在收到反馈后对当前 v0.2.1 工作区复跑 `npm run typecheck`：通过（2026-12-20）。

## 阶段 3 收尾验证（2026-12-20）：Alt+W 强制整页 + 修饰键悬停单段

### 环境与方式

- `npm run typecheck`：通过（TypeScript strict）；`npm run build`：通过，输出 `dist/chrome-mv3`（v0.2.1）。
- 真实 Chrome 159.0.8154.113（已安装的 Google Chrome，`--headless=new` + 全新临时 profile，
  未使用用户日常 profile）；通过 CDP `Extensions.loadUnpacked` 加载 `dist/chrome-mv3`。
- 本地测试页（127.0.0.1）：`main` 内 h1 + 40 个 p + `pre/code`，`main` 外一个 section（h2 + p），以及 textarea。
- 本地 OpenAI 兼容 mock（仅测试用假 Key，非用户真实 Key，配置经扩展 Options 页面 `settings/update` 写入）
  实现 DeepSeek XML 批量 / 单段协议；含 "HOVER" 的文本延迟 450ms，用来观察加载占位与取消。
- 自动化在页面/Options 的真实扩展上下文中执行，用 CDP `Input.dispatchKeyEvent` / `dispatchMouseEvent`
  发送真实键盘与鼠标事件；共 **46 项断言全部通过**，页面全程无未捕获异常、mock 无协议解析错误。

### Alt+W 强制整页

- 初始懒加载：视口上下附近已翻译 **39/43** 个候选，页面末尾段落与 `main` 外段落未翻译。
- 按 `Alt+W`：全部 **43/43** 个符合条件块完成翻译（包括 `main` 外 h2/p、页面末尾段落）；
  `pre/code`、textarea 仍被跳过。整页新增部分使用 DeepSeek 批量协议（非逐段请求）。
- 页面内 Shadow DOM toast 显示「已开启整页强制翻译 · 再按 Alt+W 恢复视口懒加载」；所有译文可见。
- 再按 `Alt+W`：toast 显示「已恢复视口懒加载」。随后在 `main` 内新增段落仍由
  MutationObserver + IntersectionObserver 自动翻译；在 `main` 外新增段落未被懒加载模式扫描。
- 控制面板：可打开面板，显示「视口懒加载」与「翻译整页」按钮；点击「翻译整页」后切换为
  「整页强制模式」/「恢复视口懒加载」，并翻译 `main` 外段落。
- 全程宿主 `document.head` 的 `<style>` 数量为 0；悬浮球与面板仍在 Shadow Root。

### 修饰键悬停单段

- `Alt+A` 切回原文（44 个已有译文节点全部隐藏但保留）后，新增一个未翻译段落并把鼠标移上去，
  按下 Control（默认 `hoverTranslate`）：原文后出现 `data-mit-hover="true"` 的「翻译中…」占位，
  收到 mock 响应后替换为单段译文；原文保持可见（双语预览）。
- 第一次悬停恰好新增 1 次单段 mock 调用；松开 Control 后临时节点立即移除，原自动翻译节点保持隐藏。
- 再次悬停命中 EngineManager 的 IndexedDB 缓存，mock 请求数不变（未重复计费）。
- 按住 Control 把鼠标移到 `pre/code`：不生成悬停译文，并清除上一个临时译文；
  在段落之间移动会切换到新目标。悬停一个正由自动翻译管理的段落不会产生重复译文或额外请求。
- 页面翻译开启时，`main` 之外（自动提取不管理）的普通段落仍可悬停单段翻译。
- 在 450ms 延迟响应到达前松开 Control：占位立即移除，请求取消；等待超时后晚到响应不会重新注入。
- 页面模式/设置变化会清理临时悬停译文；`Alt+A` 再次开启页面翻译后，悬停过的新段落正常进入自动翻译队列。

### 备注

- 本节的 DeepSeek 调用来自本地 mock，仅用于验证快捷键/DOM/缓存/取消行为；真实 DeepSeek 官方 API
  可用性已由用户在本机实测确认（见上一节）。
- 本记录写于阶段 3 收尾时；阶段 4（PDF）随后已完成，验证见 `docs/VERIFICATION-stage-4.md`。阶段 5–6（YouTube 字幕、图片/漫画）仍未开始。
