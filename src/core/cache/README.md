# 缓存层（阶段 2，已实现）

使用 Dexie.js 建立 IndexedDB（数据库 `myImmersiveTranslate`）：

- 译文缓存主键：`engine + model + targetLang + sha256(text)`，保存 text / translation / createdAt，用于命中校验与调试。
- 仅 Background 直接操作缓存；缓存不可用时降级为直接翻译，不阻断主流程。
- `EngineManager` 会去重同批重复文本、优先命中缓存、对未命中段落分片/打包后写回缓存。
- 术语表尚未建表，待后续阶段实现。
