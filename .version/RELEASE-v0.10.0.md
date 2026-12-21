# Release v0.10.0

重写九个随包技能的 `description`，使每个技能聚焦精确触发路由（触发意图、常见说法与负向边界），彼此独立且不包含其他技能名称。

## 变更

- 更新 `prompt-check`、`project-audit-review`、`issue-to-pr`、`blackbox-test`、`pr-review-merge`、`project-feature-discovery`、`task-report-generator`、`deep-optimize`、`sol-decision-council` 的 frontmatter `description`，统一采用 `|-` 块标量，避免含 ` #123`、` #12` 的文本被 YAML 解析为行内注释。
- `test/skills.test.mjs` 改用 `yaml` 解析 frontmatter 后与技能注册结果比对，兼容块标量描述；`package.json` 与 `package-lock.json` 补充 `yaml` devDependency。
- 同步更新 `README.md` 安装版本、兼容范围表与版本日志段落。

## 验证

- 九套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`。
- 逐个使用 `yaml` 解析九个 `SKILL.md` 的 frontmatter，确认解析出的 `description` 与目标文本逐字一致，且除 `description` 外 `name`、其余 frontmatter 与正文均未变化。
- 本轮只完成本地自动化测试、语法检查、打包预览与解析校验，未在真实 DSH 会话中验证触发路由效果。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- `description` 仅影响模型技能选择与触发提示，实际是否命中仍受模型与宿主工具能力影响。

## Commit History

```text
e2ad2eb feat: 重写九个随包技能触发描述
```
