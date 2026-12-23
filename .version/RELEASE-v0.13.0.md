# Release v0.13.0

适配 DSH `0.3.0-rc.5`，同步升级全部 `@deepseek-ai/dsh-*` 依赖与测试 fixture，并将 `README.md` 中的历史版本兼容表折叠，默认仅展示最新版本兼容情况。

## 变更

- 升级 `package.json` 中的 `engines.dsh`、`dependencies`、`peerDependencies` 与 `devDependencies` 至 `0.3.0-rc.5`，重新生成 `package-lock.json`。
- 更新预览测试 fixture 为 `test/fixtures/dsh-preview-0.3.0-rc.5.json`，并同步 `test/client.test.mjs` 与 `test/tool-schema.test.mjs` 引用。
- 优化 `README.md`「兼容范围」章节：默认仅展示最新 `0.13.0` → `0.3.0-rc.5` 兼容行，历史版本（`0.1.1 – 0.12.0`）收入 `<details>` 折叠块。

## 验证

- 十套 `npm test` 全部通过（基于全新 `npm install` 安装的 `0.3.0-rc.5` 官方包，含 `test/version.test.mjs`）。
- `npm pack --dry-run` 打包内容完整。

## 兼容与限制

- 精确支持 DSH `0.3.0-rc.5` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本及客户端需独立验证。

## Commit History

```text
f4eee3f feat: 适配 DSH 0.3.0-rc.5 并折叠 README 历史版本兼容表
```
