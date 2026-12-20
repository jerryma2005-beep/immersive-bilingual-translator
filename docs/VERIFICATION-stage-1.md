# 阶段 1 验证记录

验证时间：2026-12-20（Asia/Shanghai）

## 构建与开发命令

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 通过（TypeScript strict，无错误） |
| `npm run build` | 通过，输出 `dist/chrome-mv3`（Manifest V3；原先生成到隐藏的 `.output/`，现已迁移到可见目录） |
| `npm run dev` | 通过：WXT 0.21.5 dev server 启动在 `http://localhost:3000`，`web-ext` 自动打开 Chrome；临时 profile 的 `Secure Preferences` 确认加载的是开发构建 |

> 路径变更说明（2026-12-20 后续）：WXT 配置新增 `outDir: 'dist'`，构建输出迁移到可见的
> `dist/chrome-mv3` / `dist/chrome-mv3-dev`，避免 macOS Finder 与 Chrome 文件夹选择器忽略以 `.` 开头的目录。

构建后的 manifest 核对：

- `permissions`: `storage`, `activeTab`；`host_permissions`: `<all_urls>`；
- `options_ui.open_in_tab: true`；
- `content_scripts` 全站点注入；无遥测、登录或额外 host 权限。

## 实机端到端（Chrome for Testing 159.0.8154.112，全新临时 profile）

1. **Popup（真实 `chrome.action.openPopup()` 工具栏弹窗）— 24 项通过**
   - 实际视口 380×447，内容高度 447，无滚动条、无横向溢出。
   - 初始 Google 引擎 / 双语模式；当前站点开关默认开启。
   - 站点开关关闭时向共享 `siteRules` 写入 `127.0.0.1`，再开启时移除；
     标签与 `aria-checked` 同步变化。
   - 切换 Microsoft / DeepSeek 引擎、仅译文 / 双语对照都立即落盘并反映在 UI。
   - 在 Popup 切换引擎后，已打开的 Content Script 面板实时显示 DeepSeek（广播生效）。
   - 「完整设置」打开 Options 页且正常渲染，无保存错误。
   - 弹窗 DOM 中不出现 API Key。

2. **Options — 46 项通过**
   - 默认值：Google、并发 4、批量 3000、DeepSeek 模型 `deepseek-v4.1-flash-1214`、
     Base URL `https://api.deepseek.com`、双语、muted 主题。
   - 切换 DeepSeek 后出现配置面板：API Key 为密码输入，System Prompt 存在；
     测试连接按钮在阶段 1 禁用。
   - 输入 API Key、自定义 Base URL、自定义 Model ID、并发、批量上限，均经 Background 持久化；
     Base URL 末尾 `/` 被归一化，空模型不会被写入。
   - 外观分区：主题高亮、仅译文/双语对照切换、译文颜色 `#d97706`、字号 18；
     实时预览的计算样式与配置一致。
   - 快捷键录制：`Alt+K` 组合键、单独的 `Alt` 悬停修饰键均能记录；恢复推荐值恢复为 `Alt+A` / `Control`。
   - 网站规则：完整 URL 规范化为 `example.com`；`*.docs.example.org` 可添加、可移除；
     黑/白名单切换正常。
   - 刷新 Options 后 engine / API Key / 主题 / 并发 / 站点规则均保留且无「保存失败」。
   - `app/ping` 返回正常。

3. **Content Script（本地 8765 测试页）— 36 项通过**
   - 扩展以 `<my-immersive-root>` + open Shadow Root 注入；
     host 为 `position: fixed; 0×0; pointer-events: none; z-index: 2147483647`，位于视口原点。
   - 宿主 `<head>` 的 style/link 数量保持不变，MutationObserver 记录 0 次变更；
     宿主 body 字体等计算样式未改变。
   - 面板展示 hostname、当前引擎（跟随 Options 广播）、双语模式；包含
     双语/原文开关、暂停/继续、三引擎切换、翻译本页图片入口、漫画模式。
   - 上述交互后 `image.mangaMode` 持久化并可回关；Toast 明确提示阶段 6 才接入 OCR/重绘。
   - 安全边界（在 Content Script 的 isolated world 直接调用 `chrome.runtime.sendMessage` 验证）：
     - `settings/get-public` 成功，返回对象不含 `engines` / API Key / Base URL / System Prompt；
     - `settings/get`、`settings/update` 被 Background 以 `FORBIDDEN` 拒绝；
     - 向 `settings/update-public` 塞入私有 `engines` 字段被以 `INVALID_PAYLOAD` 拒绝。

4. **控制台**：三套流程没有扩展自身的 `console.error` / `Runtime.exceptionThrown`；
   Content 测试日志中唯一一条为测试页缺少 favicon 的 404，与扩展无关。

测试使用临时 `/tmp` 的 CDP 脚本与测试 profile，没有向仓库写入测试密钥或测试脚本；
截图存于 `docs/screenshots/`。阶段 2 尚未开始。
