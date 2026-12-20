# 网页 DOM 翻译层（阶段 3，核心已实现）

已实现：

- 正文区域识别与候选文本块提取（`p, h1-h6, li, blockquote, td, figcaption` 与纯文本容器）；
  强制整页模式（`extractBlocks(..., { fullPage: true })`）忽略正文根节点/站点白名单，仍保留安全与站点排除规则。
- 过滤 `code, pre, kbd, script, style, svg, math, .katex, .MathJax, textarea, input, [contenteditable="true"]`，
  保留 `a / strong / em` 等行内结构，不破坏宿主交互。
- GitHub、X/Twitter、Reddit、Hacker News、Medium、Substack、arXiv 的站点级选择器规则。
- `IntersectionObserver` 视口优先 + 上下约 1 屏懒加载；`MutationObserver` 处理 SPA/瀑布流新节点（防抖、去重、可销毁）。
- 在原文后注入 `<font class="my-immersive-trans">` 内联样式译文（列表/单元格内追加，保留命名 slot）；
  支持 muted / bar / underline / highlight / blur 主题；还原原文只隐藏不丢弃缓存。
- `TranslationController` 管理整页翻译生命周期、每批 ≤20 段、Abort/取消、错误状态与进度订阅；
  `TranslationPageWatcher` 管理 IO（视口上下各 1 屏）、MutationObserver（260ms 防抖）与清理。
- `item-view.ts` 处理渲染、仅译文隐藏原文、主题刷新；`renderer.ts` 只写内联样式，不向宿主 `<head>` 注入 CSS。
- `PageShortcutController` 监听 `Alt+A` 切换双语/原文、`Alt+W` 切换强制整页模式（均可自定义）；
  整页模式再按一次恢复视口懒加载，控制面板提供同等入口，新增节点在整页模式下同样跳过视口判定。
- 悬停单段：`HoverTranslationController` 管理修饰键/指针生命周期（`hover-modifiers.ts`），
  `hover-target.ts` 按与提取器一致的规则定位当前块并排除代码/输入区/插件 Shadow UI；
  `HoverPreview.ts` 管理临时译文节点、单段请求、取消与晚到响应清理。悬停节点带
  `data-mit-hover="true"`，不进入缓存键以外的持久状态；EngineManager 缓存避免重复计费。
- 已验证：`npm run typecheck`、`npm run build` 通过；Chrome 159 临时 profile + 本地 OpenAI 兼容 mock
  46 项断言通过（详见 `docs/VERIFICATION-web-translation.md`）。

图片/漫画按钮目前只保留入口。
