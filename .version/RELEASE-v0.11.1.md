# Release v0.11.1

修复 `/dev-pre-check`、`/perf-deep-optimize` 等命令在 DSH `0.3.0-rc.4` 下提交后输入框残留命令文本且卡死不可编辑的问题。

## 变更

- 修复 `lib/index.js`：所有长耗时工作流命令（`/dev-pre-check`、`/perf-deep-optimize`、`/dev-feat`、`/dev-fix`、`/dev-refactor`、`/dev-test`、`/dev-resume`）改为在入口同步校验 `userQuestions` 服务可用性后立即返回 `{ kind: "success" }`，并将问卷交互与 AI 分析确认移至后台推进，使 DSH `SubmitMachine` 立即提交清空草稿并解除输入冻结。
- 修复 `lib/pending-intent.js`：在监听 `command/run` 时忽略本命令自身 `commandId`，继续保留新消息、新命令、工作目录切换、会话销毁与插件卸载的中止及 `/dev-resume` 恢复保护。
- 补齐回归测试：在 `test/perf-deep-optimize.test.mjs` 新增真实 `CommandRuntime` 下的非阻塞返回与后台弹卡验证，并同步更新 `test/attachments.test.mjs` 与 `test/resume.test.mjs`。
- 同步更新 `README.md` 安装版本、兼容范围表与版本日志摘要。

## 验证

- 九套 `npm test` 全部通过（含 39 项确认恢复回归与新增输入框非阻塞回归）。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含全部 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。

## Commit History

```text
4e4da3b fix: 命令立即返回并在后台推进确认流程，避免 DSH 输入框卡死
```
