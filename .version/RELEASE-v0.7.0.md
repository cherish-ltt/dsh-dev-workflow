# Release v0.7.0

适配 DSH `0.3.0-rc.3`（`@deepseek-ai/cordis ~4.2.1`），同步依赖声明、测试 fixture 与文档。

## 变更

- 升级 `engines.dsh` 为 `0.3.0-rc.3`；peerDependencies 精确声明 `@deepseek-ai/cordis ~4.2.1` 与 `dsh-commands`、`dsh-llm`、`dsh-tools`、`dsh-user-questions`、`dsh-skill`、`dsh-system-prompt` 的 `0.3.0-rc.3`；`dsh-skill-filesystem` 升级为 `0.3.0-rc.3`。
- devDependencies 同步升级 `@deepseek-ai/cordis ~4.2.1` 与全套 `0.3.0-rc.3` DSH 测试依赖，重建并同步 `package-lock.json`。
- 预览渲染 fixture 重命名为 `test/fixtures/dsh-preview-0.3.0-rc.3.json` 并更新来源标记（`@deepseek-ai/dsh-client-ui-primitives@0.3.0-rc.3/src/client/markdown/MarkdownText.tsx + render.tsx`），同步更新 `test/client.test.mjs` 与 `test/tool-schema.test.mjs` 引用。
- 核对上游 `0.3.0-rc.2` 到 `0.3.0-rc.3` 包差异：`dsh-user-questions` 新增可选阻塞超时（`timeoutMs` / `QuestionDeadline`），不传 `timeoutMs` 时保持原有无超时提问语义；`dsh-client-ui-user-questions` 在 `QuestionComposer` 卡片头部新增自动拒绝倒计时展示及交互保活监听，`[data-question-scroll]` 选项与详情 DOM 结构及 `dsh-client-ui-primitives` 渲染输出均无破坏性变化。
- `README.md` 更新安装版本为 `0.7.0`、补充兼容范围表与目录结构中的版本说明文件及开发验证说明。

## 验证

- 按 lockfile 执行 `npm ci` 后，八套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与四个 `skills/<name>/SKILL.md`。
- 本轮只完成本地自动化测试、语法检查与打包预览，未在真实 DSH 会话或浏览器中进行手工验收。

## 兼容与限制

- 精确支持 DSH `0.3.0-rc.3` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- 随包技能仍为四个，客户端预览增强仍依赖宿主问题卡 DOM 结构；真实浏览器中的视觉布局与交互未在本轮手工验收。

## Commit History

```text
6668ac4 feat: 适配 DSH 0.3.0-rc.3
```
