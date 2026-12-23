# Release v0.11.0

新增 `/perf-deep-optimize` 深度性能优化与代码精简两阶段命令，并同步对齐随包九个技能至最新规范。

## 变更

- 新增 `lib/perf-deep-optimize.js` 并在 `lib/index.js` 注册 `/perf-deep-optimize` 命令：
  - 不带参数时不弹目标输入框，直接以当前项目整体为目标，支持附带图片和文件。
  - 触发命令后本地直接通过 DSH 提问卡片（零模型 Token）一次性收集「优化取向」（性能与内存平衡 / 速度优先 / 内存优先）与「改动深度」（仅优化内部实现 / 可改 Public API / 允许彻底重构），并将选中项标签与详情说明（`选项 — 说明`，自定义输入保留原文）直接拼入提示词。
  - 阶段 1 只读探查源码，排查非性能算法类的特殊业务约束，按需对 0~N 处特殊位置发起「遵守原逻辑 / 允许突破限制」确认，再汇总边界由 `dev_ask` 确认开工（支持「确认开工 / 调整边界 / 取消优化」）。
  - 阶段 2 确认开工后通过 `lib/skills.js` 新增的 `loadDeepOptimize` 与既有 `loadTaskReport` 实时读取最新 `deep-optimize` 与 `task-report-generator` 技能，明确用户已确认的边界优先级高于技能默认红线，并按 `task-report-generator` 输出最终报告。
- 导出 `lib/pre-check.js` 的 `waitForRestatement` 供复用。
- 对齐仓库内全部九个随包技能（`blackbox-test`、`deep-optimize`、`issue-to-pr`、`pr-review-merge`、`project-audit-review`、`project-feature-discovery`、`prompt-check`、`sol-decision-council`、`task-report-generator`）至最新规范。
- 新增 `test/perf-deep-optimize.test.mjs`，同步更新 `test/append-system.test.mjs`、`test/skills.test.mjs`、`package.json` 与 `README.md`。

## 验证

- 九套 `npm test` 全部通过（含新增 `test/perf-deep-optimize.test.mjs`）。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`（含 `lib/perf-deep-optimize.js`）、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- 提示词阶段边界与确认流程为提示词与命令流控约束，非文件系统沙箱。

## Commit History

```text
9b4fcaf feat: 新增 /perf-deep-optimize 深度性能优化命令
61bbd9c chore: 对齐九个随包技能至最新规范
```
