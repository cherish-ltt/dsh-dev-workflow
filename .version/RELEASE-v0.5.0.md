# Release v0.5.0

重写 `prompt-check` 流程，新增随包 `task-report-generator` 技能，并让全局规则在存在专用 SKILL 时让位。

## 变更

- 新增 `task-report-generator` 技能，作为第 4 个随包技能分发：任务收尾统一输出「结果与验证 / 前后对比 / 自我 Review」，未实测的结果必须标注预期，失败与未验证项必须披露。
- `prompt-check` 重写为七步流程：分析原始提示词 → 只读探索真实项目 → 只分析不执行 → 关键不确定项一次性提问 → 固定五段复述 → 用户确认 → 开始工作；复述格式改为「已核实的现状(相关文件) / 重新复述用户 prompt / 试图解决的问题或用户目标 / 不确定之处 / 一句话概括」。
- 明确确认边界：`/dev-*` 命令流程中确认卡由命令提供，技能不再调用提问工具重复确认；直接调用 `/prompt-check` 时才自行确认，没有提问工具时等待「开工」「开始」等明确指令。
- 准备开工时读取 `task-report-generator`，按统一结构输出最终报告；技能不可用时说明原因并按全局规则第 7 节输出。
- 全局规则补充：GlobalAgentRules 与专用 SKILL 冲突时，以 SKILL 指导为主、规则作为辅助。
- 内置兜底流程、README 与测试同步新的报告小节标题及四个随包技能数量。

## 验证

- 按 lockfile 执行 `npm ci` 后完整八套 `npm test` 全部通过，其中确认恢复 39 项 node:test 用例、Skill 注册 6 项、提示词追加 12 项、版本日志 6 项；命令、原生附件、工具 schema 与客户端渲染检查全部 PASS。
- `lib/*.js`、`test/*.mjs` 语法检查通过；`npm pack --dry-run` 包含四个 `skills/<name>/SKILL.md`，安装包共 19 个文件。
- 本地环境为 macOS arm64、Node `26.14.0`、npm `11.21.3`；Linux Node 22/24 由 CI 验证。
- 排障记录：本地 `node_modules` 曾漂移到 `0.2.2-rc.5`，导致 3 项会话恢复用例失败；按 lockfile 重装 `0.2.1-rc.5` 后全部通过，未修改产品代码。

## 兼容与限制

- 继续精确支持 DSH `0.2.1-rc.5`，未升级宿主依赖或新增运行时依赖；其他宿主版本和客户端需要独立验证。
- 随包技能由 3 个变为 4 个；自定义脚本若断言技能数量或名称列表，需要同步。
- `task-report-generator` 与 `prompt-check` 都是提示词约束，不保证模型始终遵守，也不构成文件系统沙箱。
- 本轮只完成本地自动化验证与打包检查，未在真实 DSH 会话中验收新版 `prompt-check` 的交互表现；确认卡行为由既有回归测试覆盖。

## Commit History

```text
c303739 feat: 内置 task-report-generator 并重写 prompt-check 流程
25891d9 feat: 全局规则补充 SKILL 优先约定
```

署名：DeepSeek-v4.1-flash-1017(max)
