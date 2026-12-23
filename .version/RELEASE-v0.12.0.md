# Release v0.12.0

同步 `pi-dev-workflow`（v0.20.1）的核心能力：新增 `dev_todo` 会话级任务清单工具、`/dev-todos` 命令与不破坏 Prompt Cache 的每轮动态上下文提醒钩子，并同步全局规则、工作流提示词与 `dev_ask` 澄清约束。

## 变更

- 新增 `lib/dev-todo.js`：实现 `dev_todo` 工具（`create` 单条/`tasks[]` 批量、`update` 状态/字段/依赖与循环依赖拦截、`list`、`get`、`delete` 软删除、`clear`）与 `/dev-todos` 命令；状态通过 `plugin:dev-workflow/dev-todo`（`ignorable: true`）会话插件记录持久化，并同步写入原生 `todo/write` 驱动 DSH 输入框上方 TodoPanel。
- 增强 `lib/client.js`：为原生 TodoPanel 已完成项自动拆分 `#id` 与标题并应用灰色 + 删除线样式（`#id` 不加删除线），卸载时完整恢复原 DOM。
- 新增 `lib/turn-reminders.js`：通过 DSH 标准 `agent/pre-step` waterfall（`{ prepend: true }`）在包含用户新输入（`source.kind === "user"`）的 step 末尾追加 `<system-reminder>`（`source.kind = "dev-workflow-reminders"`, `form: "snapshot"`），零修改 `systemPrompt`、不破坏 Prompt Cache；内置 Todo 状态防遗忘提醒（并在新 turn 自动重同步原生 TodoPanel）与 `dev_ask` 模糊澄清提醒。
- 更新 `lib/dev-ask.js`：补充“查清现状与需求决策分开”原则文案（保留现有原生 `multiSelect` + 自研右侧预览实现）。
- 更新 `prompts/APPEND_SYSTEM.md` 与 `lib/prompts.js`、`lib/dev-prompts.js`、`lib/perf-deep-optimize.js`：同步现状与决策分离、任务清单三条防遗忘铁律以及 4 节最终报告结构（含 recap）。
- 新增 `test/dev-todo.test.mjs`，更新 `test/client.test.mjs`、`test/append-system.test.mjs`、`test/skills.test.mjs` 与 `README.md`。

## 验证

- 十套 `npm test` 全部通过（含真实 Cordis / SessionStore / ToolRuntime / SystemPrompt 验证与 `test/version.test.mjs`）。
- `npm pack --dry-run` 打包内容完整。

## 兼容与限制

- 精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；新增 `@deepseek-ai/dsh-session-store` `peerDependencies`（`0.3.0-rc.4`）。

## Commit History

```text
786a6d2 feat: 新增 dev_todo、每轮动态提醒钩子并同步全局规则与工作流提示词
```
