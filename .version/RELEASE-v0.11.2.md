# Release v0.11.2

修复 `/perf-deep-optimize` 选中推荐项（如「性能与内存平衡（推荐）」「仅优化内部实现（推荐）」）后，因 DSH 提问卡自动剥离末尾 `（推荐）` 后缀导致提示词丢失选项详情说明的问题。

## 变更

- 修复 `lib/perf-deep-optimize.js`：`formatPreference` 匹配选项时兼容去除末尾 `（推荐）` / `(recommended)` 后缀的返回值，确保所有内置选项在阶段 1 与阶段 2 提示词中都稳定附带 `选项标签 — 详情说明`。
- 更新 `test/perf-deep-optimize.test.mjs`：新增宿主剥离「（推荐）」后缀场景的回归断言。
- 同步更新 `README.md` 安装版本、兼容范围表与版本日志摘要。

## 验证

- 九套 `npm test` 全部通过。
- `lib/*.js` 与 `test/*.mjs` 语法检查通过。
- `npm pack --dry-run` 打包内容完整。

## 兼容与限制

- 仍精确支持 DSH `0.3.0-rc.4` 与 `@deepseek-ai/cordis ~4.2.1`；其他 DSH 版本、客户端与真实模型行为需独立验证。

## Commit History

```text
a745932 fix: 兼容宿主剥离推荐后缀的选项匹配，确保前置决策附带完整详情
```
