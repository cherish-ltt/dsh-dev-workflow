# Release v0.10.1

扩充九个随包技能的 `description`，补充中英文高频与边缘触发说法，并细化负向边界。

## 变更

- 更新 `prompt-check`、`project-audit-review`、`issue-to-pr`、`blackbox-test`、`pr-review-merge`、`project-feature-discovery`、`task-report-generator`、`deep-optimize`、`sol-decision-council` 的 frontmatter `description`：扩展中英文触发说法，明确排除与其他技能重叠的场景，保持技能间互不引用。
- 继续采用 `|-` 块标量，确保 `issue-to-pr` 的 `解决 #123`、`pr-review-merge` 的 `review PR #12` 以及含英文撇号的文本可被 YAML 正确解析。
- 同步更新 `README.md` 安装版本、兼容范围表与版本日志段落。

## 验证

- 九套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`。
- 逐个使用 `yaml` 解析九个 `SKILL.md` 的 frontmatter，确认解析出的 `description` 与目标文本逐字一致，且除 `description` 外 `name`、其余 frontmatter 与正文均未变化；九段描述均不包含其他技能名称。
- 本轮只完成本地自动化测试、语法检查、打包预览与解析校验，未在真实 DSH 会话中验证触发路由效果。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- `description` 仅影响模型技能选择与触发提示，实际是否命中仍受模型与宿主工具能力影响。

## Commit History

```text
5230f1d feat: 扩充九个随包技能触发描述
```
