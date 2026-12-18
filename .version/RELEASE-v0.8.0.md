# Release v0.8.0

新增四个随包技能并更新既有技能，适配 DSH `0.3.0-rc.4`（`@deepseek-ai/cordis ~4.2.1`），同步依赖声明、测试 fixture 与文档。

## 变更

- 随包技能从四个增加到八个：新增 `blackbox-test`、`deep-optimize`、`pr-review-merge`、`project-feature-discovery`，并修正 `blackbox-test` 目录名与 frontmatter 名称一致。
- 更新 `issue-to-pr` 与 `project-audit-review`：明确禁止调用、创建或委派子代理，改为当前 Agent 独立完成探索、审查与实施；同步正文排版与标题层级。
- `skills.test.mjs` 覆盖八个随包技能的名称、frontmatter、正文、来源与资源目录；`append-system.test.mjs` 同步八个技能断言。
- 升级 `engines.dsh` 为 `0.3.0-rc.4`；peerDependencies 精确声明 `@deepseek-ai/cordis ~4.2.1` 与 `dsh-commands`、`dsh-llm`、`dsh-tools`、`dsh-user-questions`、`dsh-skill`、`dsh-system-prompt` 的 `0.3.0-rc.4`；`dsh-skill-filesystem` 升级为 `0.3.0-rc.4`。
- devDependencies 同步升级全套 `0.3.0-rc.4` DSH 测试依赖，重建并同步 `package-lock.json`。
- 核对上游 `0.3.0-rc.3` 到 `0.3.0-rc.4` 相关包差异：本插件依赖的 DSH 服务包、`dsh-client-ui-primitives` 与 `dsh-client-ui-user-questions` 源码一致，仅版本声明变化；预览渲染 fixture 重命名为 `test/fixtures/dsh-preview-0.3.0-rc.4.json` 并更新来源标记，同步更新 `test/client.test.mjs` 与 `test/tool-schema.test.mjs` 引用。
- `README.md` 更新安装版本为 `0.8.0`、补充兼容范围表、八个随包技能清单与目录结构，以及开发验证说明。

## 验证

- 按 lockfile 执行 `npm ci` 后，八套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与八个 `skills/<name>/SKILL.md`。
- 实际通过原生 `dsh-skill-filesystem` provider 加载八个随包技能，目录与正文均可读取。
- 本轮只完成本地自动化测试、语法检查与打包预览，未在真实 DSH 会话或浏览器中进行手工验收。

## 兼容与限制

- 精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- 随包技能为八个，新增技能中的审查、测试、优化与交付流程均为提示词约束，实际执行仍受模型与宿主工具能力影响；客户端预览增强仍依赖宿主问题卡 DOM 结构，真实浏览器中的视觉布局与交互未在本轮手工验收。

## Commit History

```text
abd39d2 feat: 新增并更新随包技能
2fedac6 feat: 适配 DSH 0.3.0-rc.4
```
