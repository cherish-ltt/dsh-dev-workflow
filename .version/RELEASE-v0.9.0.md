# Release v0.9.0

更新最终交付报告技能、新增太阳议会决策方法论技能，并在 `/prompt-check` 工作流中按阶段由代码注入技能正文。

## 变更

- 更新 `task-report-generator`：新增第 4 节「重述与预测 (Recap & Next Step)」及模板第 4 节，报告结构由三部分改为四部分；`description` 补充“重述与预测”。
- 新增随包技能 `sol-decision-council`（太阳议会）：提供先查证、多轮分层提案问答、决策账本与终版蓝图签署的方法论指导。
- `lib/skills.js` 抽取通用技能读取逻辑，新增 `loadDecisionCouncil` 与 `loadTaskReport`；技能未找到、读取失败、正文为空或禁止模型调用时返回具体降级原因。
- `prompt-check` 复述阶段读取并注入 `sol-decision-council` 正文（`lib/pre-check.js`、`lib/prompts.js`），每轮修正后重新读取；确认执行后读取并注入 `task-report-generator` 正文到 `/dev-pre-check` 与四个 `/dev-*` 命令的执行提示词（`lib/dev-prompts.js`）；取消时不加载报告技能。
- 随包技能从八个增加到九个；同步更新 `skills.test.mjs`、`append-system.test.mjs`、`commands.test.mjs`（覆盖阶段注入、取消不加载、不可用降级与工作目录切换）与 `README.md`。

## 验证

- 八套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`。
- 本轮只完成本地自动化测试、语法检查与打包预览，未在真实 DSH 会话中验证注入后的模型行为。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- `sol-decision-council` 与 `task-report-generator` 的注入内容为提示词约束，实际遵循程度仍受模型与宿主工具能力影响。

## Commit History

```text
155f9b8 feat: 新增太阳议会技能并分阶段注入技能正文
```
