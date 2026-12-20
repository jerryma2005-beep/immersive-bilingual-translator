# 翻译引擎层（阶段 2，已实现）

契约位于 `src/types/translation.ts`：`ITranslatorEngine`、`TranslateOptions`、`EngineTestResult`。

当前实现（严格只允许三个内核）：

- `GoogleEngine`：免 Key 的 `translate.googleapis.com/translate_a/single`，可选官方 Cloud Translation v2 API Key；长文本分片。
- `MicrosoftEngine`：免 Key 模式使用当前 `edge.microsoft.com/translate/translatetext`（旧 `translate/auth` JWT 端点已于 2026-07 上游下线并返回 404）；可选 Azure Translator Key + Region；统一由 Background 发请求。
- `DeepSeekEngine`：OpenAI 兼容 `/v1/chat/completions`，默认模型 `deepseek-flash`（2026-12 官方 API 指向 DeepSeek-V4.1-Flash-1214；支持 `deepseek-v4-pro`，旧 `deepseek-v4-flash` 仍可调用）；
  `DeepSeekProtocol.ts` 实现编号 XML 协议、严格 id/数量校验与等长 JSON 兼容，格式异常自动逐段降级。
- `EngineManager`：Dexie/IndexedDB 缓存键 `engine + model + targetLang + sha256(text)`、可配置并发 FIFO 队列、
  429/5xx 指数退避（遵守 Retry-After）、`AbortController` 取消；由 Background 承接 Content Script 的翻译请求。
- `http.ts` 统一网络错误分类、超时中止与响应解析；`text.ts` 提供自然边界分片、语言映射、批量打包。

调用入口统一为 `engineManager.translate` / `cancel` / `testEngine`，由 `src/background/translation-service.ts` 承接消息。
任何引擎都不得直接操作 DOM、读取 Zustand 或绕过 Background 发网络请求。
