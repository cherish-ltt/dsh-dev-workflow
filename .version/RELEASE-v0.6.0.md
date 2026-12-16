# Release v0.6.0

适配 DSH `0.3.0-rc.2`（`@deepseek-ai/cordis ~4.2.0`），同步运行时、测试与文档。

## 变更

- 升级 `engines.dsh` 为 `0.3.0-rc.2`；peerDependencies 精确声明 `@deepseek-ai/cordis ~4.2.0` 与 `dsh-commands`、`dsh-llm`、`dsh-tools`、`dsh-user-questions`、`dsh-skill`、`dsh-system-prompt` 的 `0.3.0-rc.2`；`dsh-skill-filesystem` 升级为 `0.3.0-rc.2`。
- devDependencies 同步升级现有依赖，并新增 `dsh-session`、`dsh-session-store`、`dsh-session-data`、`dsh-session-projection`、`dsh-attachment`、`dsh-fs`、`dsh-working-directory`（均为 `0.3.0-rc.2`），同步更新 `package-lock.json`。
- `lib/session-utils.js` 的 `projectCwd` 改为优先读取 `agent.session.header?.cwd`，再回退 `meta?.cwd` 与 `process.cwd()`，适配 `Session` 不再直接暴露 `.meta` 的结构。
- `lib/client.js` 修复 `QuestionComposer` 卡片布局：为选项与详情之前的标题等前置兄弟节点标记 `data-dsh-dev-ask-lead`，注入 `[data-dsh-dev-ask-panel]>[data-dsh-dev-ask-lead]{flex:0 0 100%;order:0}` 样式，并纳入面板缓存、稳定性比较与卸载/重建清理。
- 测试迁移到 0.3.0-rc.2 原生服务：新增内存 `SessionDataService` 测试辅助并挂载 `SessionProjectionRegistry`；附件测试改用 `SessionStore` 的 `prepare`/`enter`/`announce`/`detach` 与真实会话事件；恢复测试改用 `dsh-session-store` 的 `Session`、`Session.fromData` 与 `workspace-root/change` 事件；补充最小工具根注册表测试辅助以适配新版 `dsh-tools` 对根注册表的显式要求。
- 预览渲染 fixture 替换为 `test/fixtures/dsh-preview-0.3.0-rc.2.json`（来源 `@deepseek-ai/dsh-client-ui-primitives@0.3.0-rc.2/src/client/markdown/MarkdownText.tsx + render.tsx`）；客户端测试补充前置标题 `data-dsh-dev-ask-lead` 标记、样式注入与清理回归检查。
- README 更新安装版本、兼容范围表、目录结构中的版本说明文件与本地开发验证说明。

## 验证

- 按 lockfile 执行 `npm ci` 后，八套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与四个 `skills/<name>/SKILL.md`。
- 本轮只完成本地自动化测试、语法检查与打包预览，未在真实 DSH 会话或浏览器中进行手工验收。

## 兼容与限制

- 精确支持 DSH `0.3.0-rc.2` 与 `@deepseek-ai/cordis ~4.2.0`；其他 DSH 版本、客户端与真实模型行为需独立验证。
- 适配过程中确认的宿主行为变化：`dsh-tools` 需要显式挂载工具根注册表；`dsh-system-prompt` 的 `renderPrompt` 会裁剪 section 首尾空白；已 detach 的 `Session` 不能在 `SessionStore` 之外追加事件。测试已按这些行为调整，未修改宿主。
- 随包技能仍为四个，客户端预览增强仍依赖宿主问题卡 DOM 结构；真实浏览器中的视觉布局与交互未在本轮手工验收。

## Commit History

```text
00f1e1f feat: 适配 DSH 0.3.0-rc.2
```
