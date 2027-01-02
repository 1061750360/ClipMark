# ClipMark 迭代计划

## 已实施（0.2.0）

- [x] 撤销删除：删除标注后可在详情中恢复，栈深 5 条（FIFO），按页面隔离，刷新 / 切换路由后清空。
- [x] 全部完成与历史记录：工具条「全部完成」按钮（弹确认框），确认后当前页标注按站点 + 路径 + 路由归档为历史批次并从列表移除；详情「历史」视图支持查看、复制批次 Markdown、单条恢复、恢复全部、删除记录；与「清空」（不可恢复）语义分离。
- [x] 失效标注自动检测：渲染前用选择器定位，找不到的条目不绘制标记、不写进导出的 Markdown；详情列表标示「⚠ 未找到」，仍可编辑文字或删除。失效检测仅在当前页生效，其他页面的标注按已存选择器照常导出。

## 已实施（0.3.0）

- [x] 工具条图标化：全部按钮改为图标按钮，悬浮显示名称与快捷键提示，复制按钮带条数角标。
- [x] 文本级标注：标注模式下拖动划选一段文字提需求，存储引用文字、前后文与偏移量；导出 Markdown 含「选中文字」；重定位按「偏移量 → 上下文 → 引文」三级匹配，匹配不到按失效标注处理（不绘制、不导出）。

## 已实施（0.4.0）

- [x] **npm/dev 双模式 · 前置重构**：`pins.js`（1629 行单文件）拆分为：
  - `core.js`：共享核心（标注、选择器、UI、Markdown 生成），通过 `bridge` 与宿主解耦（`bridge.annotations` / `bridge.history` / `bridge.openSettings`），核心内不再出现任何 `chrome.*` 与 `localStorage` 传输代码。
  - `pins.js`：瘦身为扩展宿主适配器（service worker 转发存储与历史操作）。
  - `adapter-local.js`：本地宿主适配器（localStorage），演示页与未来 npm 内嵌模式复用。
  - `worker.js` 注入列表改为 `settings.js → core.js → pins.js`；扩展保持零构建、零依赖。
- [x] **协作可扩展性预留**（随重构一并落地）：
  - 数据模型：每条标注写入 `createdAt`、`status`（open）、`batchId`、`author`；`restoreItem` 对缺字段旧数据向后兼容（回归测试含旧版标注场景，通过）。
  - 导出管线插件化：`core.js` 内 `exporters` Map + `renderExport`，Markdown 为首个导出器，新格式注册即可接入。
  - 存储与传输接口化（bridge）；网络层未实现，core 自身不发任何网络请求。

## 已实施（0.6.0）

- [x] **标注截图（扩展模式专属）**：设置项「标注附带截图」默认关闭（仅扩展显示）；`bridge.screenshot` 由 `pins.js` → service worker `chrome.tabs.captureVisibleTab` 提供，`core.js` 取目标外扩 40px 与视口交集，画紫色区域框与编号圆点，压缩为最大宽 1200px / JPEG 0.8（超 500KB 自动降质），存为标注 `screenshot` 字段；manifest 增加 `unlimitedStorage`。编辑窗支持「截取/更新截图」「复制截图（图片剪贴板）」「移除截图」；导出需另勾选「附带截图」，Markdown / Issue / Codex 内联 Base64 图片、JSON 增加 `screenshot` 字段。隐私说明与 README 已补充。npm/dev 内嵌模式不提供截图（曾试验 DOM→SVG foreignObject 回退，Chrome 对 `<img>` 中的 foreignObject 渲染为全黑，已放弃）。回归测试与 npm 冒烟均通过。

## 已实施（0.7.0）

- [x] **npm 包 P2（源码级定位）**：`core.js` 新增 `sourceLocation(el)`，按 `data-clipmark-source` → React `__reactFiber$*` + `_debugSource` / `_debugStack`（兼容 React 18 字符串栈与 React 19 Error 栈，跳过 `node_modules` 帧）→ Vue `__vueParentComponent` + `__file` 的顺序探测，也支持 `window.__clipMarkSourceLocator` 自定义解析器；Vite 插件注入 `__clipMarkSourceRoot` 将绝对路径收敛为项目相对路径。源码位置显示于编辑窗，并写入 Markdown（「源码位置」）、JSON（`source` 字段）、GitHub Issue 与 Codex 提示词；无调试信息时静默降级，不发网络请求。回归测试 `test/source-locate.cjs` 与真实 React 19 / Vue 3 开发态均已验证。构建产物 sourcemap 反查暂留作 `__clipMarkSourceLocator` 的接入点，未内置。

---

# 待办清单（按优先级）

## P0 — 近期优先

（0.4.0 已完成前置重构与协作预留，见「已实施」。）

## P1 — npm/dev 双模式落地 + 低成本协作探路

- [x] **npm 包 P1（免扩展注入验证）**（0.4.0 已实现，待发布）：monorepo 子目录 `packages/clipmark/`，不建独立仓库。`extension/core.js` 为单一事实源，`prepack`（`scripts/sync-package.mjs`）自动同步 core.js / settings.js / adapter-local.js / LICENSE；`vite.js` 插件 `apply:'serve'` 仅 dev server 生效，serve 包内脚本并注入三个 `<script>` 标签；生产构建零污染（`vite build` 产物已验证无 ClipMark 痕迹）。端到端冒烟通过：工具条出现、标注写入页面 localStorage（含协作预留字段）、无页面错误。示例项目 `test/npm-demo/`。发布前仅剩：确认包名（`clipmark` 已查重可用）→ `cd packages/clipmark && npm publish`。
- [x] **多格式导出**（0.5.0 已实现）：基于插件化导出管线新增三个导出器——JSON（选择器、预期结果、协作预留字段）、GitHub Issue（任务清单 `- [ ]` 模板）、Codex 提示词（项目路径占位 + 全部条目拼成一条指令）。详情面板「导出格式」切换器实时切换预览，工具条「复制」跟随当前格式；默认 Markdown 不变。回归测试与 npm 冒烟均通过。

## P2 — npm 双模式增强 + 体验补齐

- [ ] **手动框选区域**：拖拽画矩形作为一个「区域」，覆盖 Canvas / 图表等无法按元素选点的场景。
- [ ] **失效标注「重新选点」**：原地更新选择器，可结合文本级标注一起评估。

## P3 — 暂缓

- [ ] **跨设备同步**：`chrome.storage.sync`（注意 ~100KB 限制）或用户自有 WebDAV。可视为协作（云端传输）的前哨验证。
- [ ] **深入 iframe 与开放 Shadow DOM**（prod 扩展侧）：先支持同源 iframe 与 open shadow root，封闭的继续排除。npm 内嵌模式天然规避此问题，扩展模式另行排期。
- [ ] **AI 辅助润色**：把多条标注整理成结构化需求文档；需网络请求，做显式开关 + 用户自带 API key。
- [ ] **Firefox 移植 + 界面英文 i18n + 浮层深色模式适配**。
- [ ] **MCP 服务器**：让 Claude Code / Codex 直接读取 ClipMark 的标注记录。暂缓（2027-01）：手动复制已足够快，需求待 npm/dev 双模式落地后重新评估。

## 远期 — Figma 式协作（需求已确认，暂缓实施）

- 定位：测试标注后上传云端，开发查看需求、评论、状态流转（待办 / 完成）。
- 前置条件：P0 前置重构完成、协作预留字段与接口就位；建议先用 P1 的「多格式导出 + MCP」验证协作主链路（测试 → 开发 → AI）。
- MVP 路线：只读分享快照链接（轻量后端）→ 评论与状态流转 → 实时协同看板。
- 实施时需重写「适用范围与隐私」章节：账号体系、数据归属、传输与存储安全。

---

## 备注

- 失效标注的「重新选点」（原地更新选择器）暂未实施，可结合文本级标注一起评估。
- 优先级依据：P0 重构打底与协作预留；P1 验证 npm 模式可行性与协作过渡方案；P2 增强；P3 锦上添花。协作确认要做但暂缓，扩展性已在 P0 预留；MCP 按用户决定暂缓（手动复制更快）。
