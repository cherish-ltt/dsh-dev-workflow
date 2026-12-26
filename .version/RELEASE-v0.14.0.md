# Release v0.14.0

适配 DSH `0.4.0-rc.1` 与 `@deepseek-ai/cordis ~4.3.0`，同步升级全部 `@deepseek-ai/dsh-*` 依赖、测试 fixture 与文档兼容记录。

## 变更

- 升级 `package.json` 中的 `engines.dsh`、`dependencies`、`peerDependencies` 与 `devDependencies` 至 `0.4.0-rc.1`，同步升级 `@deepseek-ai/cordis` 范围至 `~4.3.0`，重新生成 `package-lock.json`。
- 更新预览测试 fixture 为 `test/fixtures/dsh-preview-0.4.0-rc.1.json`，核验 `@deepseek-ai/dsh-client-ui-primitives@0.4.0-rc.1` 渲染器输出一致，并同步 `test/client.test.mjs` 与 `test/tool-schema.test.mjs` 引用。
- 更新 `README.md` 安装命令版本号、顶部「兼容范围」最新行（原 `0.13.0` 行移入 `<details>` 历史记录表）、目录树示例与底部版本验证记录。

## 验证

- 语法检查：`for f in lib/*.js test/*.mjs; do node --check "$f"; done` 通过。
- 十套 `npm test` 全部通过（基于全新 `npm install` 安装的 `0.4.0-rc.1` 官方包，含 `test/version.test.mjs`）。
- `npm pack --dry-run` 打包内容完整。

## 兼容与限制

- 精确支持 DSH `0.4.0-rc.1` 与 `@deepseek-ai/cordis ~4.3.0`；其他 DSH 版本及客户端需独立验证。

## Commit History

```text
0032566 feat: 适配 DSH 0.4.0-rc.1
23d27ec chore(agent): baseline — the task worktree started here
```
