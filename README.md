# @ghyper9023/dsh-dev-workflow

> [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的 dev 工作流插件：六个任务命令（含 `/perf-deep-optimize`）、`/dev-resume` 确认恢复、`/dev-todos` 清单查看、`dev_ask` 结构化提问、`dev_todo` 会话级任务清单、每轮动态上下文提醒钩子、九个原生 Skill 与追加全局规则。

## 核心理念

先通过 `prompt-check` 理解需求，再由用户确认后执行；以实际证据和验证结果交付。

- **技能优先**：需求理解由可编辑的 `prompt-check` 指导，不再以硬编码文本作为主要来源；技能不可用时明确提示并使用新版内置流程。
- **确认后执行**：只读探索、关键澄清、需求报告、确认卡、正式工作；已确认的常规操作和实施计划不重复确认。
- **如实交付**：全局规则要求报告结果、自我 Review 和可观察的前后对比，不把计划或预期当作实测；确认执行后由代码注入 `task-report-generator`，按统一结构交付报告。

这些是提示词约束和命令流程控制，不是文件系统沙箱，也不能保证模型始终遵守所有指令。

## 安装

```bash
dsh plugin --profile web add @ghyper9023/dsh-dev-workflow@0.14.0
```

装完按宿主提示启用或重启对应客户端。把 `web` 换成你的 profile 名即可（内置模板包括 `web`、`headless`、`acp`、`sdk`、`sdk-minimal`）；`dev-*` 的确认卡需要交互界面。`desktop` 由 Electron 管理，npm CLI 不接受其插件管理请求，见[安装细节](#安装细节)。

### 兼容范围

| 插件版本 | DSH 基准 | 兼容说明 |
|---|---|---|
| `0.14.0` | `0.4.0-rc.1` | 本版精确支持该宿主版本，已验证官方服务；其他版本及客户端需独立验证。 |

<details>
<summary>历史版本兼容记录（0.1.1 – 0.13.0）</summary>

| 插件版本 | DSH 基准 | 兼容说明 |
|---|---|---|
| `0.13.0` | `0.3.0-rc.5` | 上一版本的依赖声明基准；本版已升级宿主依赖，未重新测试该历史组合。 |
| `0.12.0` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.11.2` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.11.1` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.11.0` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.10.2` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.10.1` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.10.0` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.9.0` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.8.0` | `0.3.0-rc.4` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.7.0` | `0.3.0-rc.3` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.6.0` | `0.3.0-rc.2` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.5.0` | `0.2.1-rc.5` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.4.0` | `0.2.1-rc.5` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.3.0` | `0.2.1-rc.5` | 历史版本的依赖声明基准，本轮未重新测试。 |
| `0.1.1`–`0.2.1` | `0.2.1-rc.2` | 历史版本的依赖声明基准，本轮未重新测试这些历史组合。 |

</details>

DSH 会检查插件声明的兼容范围；不要用 `alpha` 或强制忽略兼容检查代替受支持版本。`latest` 标签会变化，升级其他 DSH 版本前应重新验证。

## 包含内容

| 能力 | 形式 | 说明 |
|---|---|---|
| `/dev-pre-check` | 斜杠命令 | 执行前意图校验：先复述意图，确认后才动手 |
| `/perf-deep-optimize` | 斜杠命令 | 深度性能优化与代码精简：本地先选优化取向与改动深度，再只读探查特殊业务约束并按实测基线执行 |
| `/dev-feat` | 斜杠命令 | 新功能实现 |
| `/dev-fix` | 斜杠命令 | 问题修复 |
| `/dev-refactor` | 斜杠命令 | 重构 |
| `/dev-test` | 斜杠命令 | 测试补充 |
| `/dev-resume` | 斜杠命令 | 在原会话恢复最近一次完整待确认报告 |
| `/dev-todos` | 斜杠命令 | 查看当前会话的全部 `dev_todo` 任务清单 |
| `dev_ask` | 工具 | 结构化提问：需求澄清、方案取舍、分轮追问 |
| `dev_todo` | 工具 | 会话级多步骤任务清单：支持批量创建、依赖环校验、持久化回放与原生 TodoPanel 同步 |
| 每轮动态提醒 | `agent/pre-step` 钩子 | 不破坏 Prompt Cache：每轮用户输入后自动注入 Todo 清单状态与模糊澄清提醒 |
| `prompt-check` | Skill | 先探索真实项目，再复述需求并等待确认 |
| `sol-decision-council` | Skill | 太阳议会：先查证、多轮提案问答与终版蓝图签署的方法论指导 |
| `task-report-generator` | Skill | 任务收尾统一输出结果、前后对比、自我 Review 与重述预测 |
| `project-audit-review` | Skill | 验证项目问题并交付 Issue，不修复正式代码 |
| `issue-to-pr` | Skill | 检查协作状态、认领 Issue、修复验证并交付 PR |
| `blackbox-test` | Skill | 补充黑盒测试覆盖并交付缺陷 Issue，不修复业务代码 |
| `deep-optimize` | Skill | 基于实测基线深度优化性能或精简代码库 |
| `pr-review-merge` | Skill | 按风险审查、验证、合并 PR 并清理无用分支 |
| `project-feature-discovery` | Skill | 探索并评估高价值新功能需求 Issue |
| 追加系统提示词 | 提示词 section | 默认开启，可独立关闭的新版八节全局行为规则 |

## 安装细节

`add` 会自动把包写入 profile 的 `dependencies` 与 `dsh.profile.bundles`，无需手工编辑。`dsh plugin --profile <name>` 将余下参数原样交给 pnpm，因此支持上面的 `包名@版本` 写法；npm CLI 需要 pnpm 在 PATH 中。

也可手动 link 本地目录，编辑 `~/.dsh/profiles/<profile>/package.json`：

```json
{
  "dependencies": {
    "@ghyper9023/dsh-dev-workflow": "link:/path/to/dsh-dev-workflow"
  },
  "dsh": {
    "profile": {
      "bundles": [
        "@deepseek-ai/dsh-base",
        "@deepseek-ai/dsh-web-app",
        "@ghyper9023/dsh-dev-workflow"
      ]
    }
  }
}
```

Desktop 可使用其插件界面或内置命令管理已初始化的 profile。若手动编辑 `~/.dsh/profiles/desktop/package.json`，先完全退出应用，`dependencies` 与 `dsh.profile.bundles` 两处都要加上包名；若用 link 挂载，还需确保 `node_modules/@ghyper9023/` 下存在指向本仓库的软链接。改完重启客户端生效。

## Skill 注册与维护

九个技能放在 `skills/<name>/SKILL.md`，随 npm 安装包一起分发。插件通过 DSH 官方 `dsh-skill-filesystem` provider 注册到原生 `skills` 服务，不复制到用户目录，也不使用私有技能注册表。宿主提供技能目录和加载工具时，可按普通 DSH Skill 发现、读取它们；注册本身不会自动执行审查、创建 Issue 或发布 PR。

插件的 `dev-workflow` provider 只扫描包内 `skills/`，以原生 `bundled` 优先级参与合并，不重复扫描项目或用户目录。宿主启用默认文件系统 provider 时，同名技能沿用 DSH 原生优先级：

| 优先级（高到低） | 来源 |
|---|---|
| 1 | 项目 `.dsh/skills/` |
| 2 | 项目 `.agents/skills/` |
| 3 | 运行时注册的技能 |
| 4 | 宿主配置的自定义技能目录 |
| 5 | 用户 `$DSH_HOME/skills/`（默认 `~/.dsh/skills/`） |
| 6 | 用户 `$DSH_AGENTS_HOME/skills/`（默认 `~/.agents/skills/`） |
| 7 | 插件随包提供的 `skills/` |

该顺序适用于同一作用域层；当前代理更近的作用域层优先于全局层。命令读取时传入当前代理及项目目录，遵循相同规则。

例如在项目 `.agents/skills/prompt-check/SKILL.md` 保存同名技能，即可在该项目覆盖随包版本。优先级更高的同名技能不会与随包正文拼接；检查实际加载来源，避免误以为修改了未被选中的文件也会生效。

每轮需求复述前都通过原生服务读取当前 `prompt-check` 与 `sol-decision-council` 正文，包括用户修正后重新分析、超时重试；确认执行后再读取 `task-report-generator` 正文并注入执行提示词。只修改已发现技能的正文时，**下次读取就会生效，无需修改 JavaScript 或重启插件**；已发送的历史消息不会被追溯替换。新增、重命名或修改 frontmatter 由宿主目录监听更新发现结果。修改已安装 npm 包可能被升级覆盖，长期定制宜使用项目或用户技能目录。

当 `prompt-check` 未找到、读取失败、正文为空或禁止模型调用时，命令提示具体原因，并使用以新版技能为模板的内置需求确认流程。例如：`未找到 prompt-check 技能，使用内置需求确认流程。` `sol-decision-council` 或 `task-report-generator` 不可用时同样提示具体原因，并继续当前流程或按全局规则输出报告。读取被宿主中止不属于正常降级，不应继续发送执行提示词。

原生服务读取时保留完整正文；通过模型的 `skill` 工具加载长技能后，仍可能受到宿主上下文压缩策略的工具结果裁剪，尤其是长安装路径下的 `issue-to-pr`。本插件不修改宿主压缩策略；显式 `/issue-to-pr` 调用使用原生指令注入，不走工具结果裁剪路径。

## `/dev-pre-check`

在真正动手前插入一道意图校验闸门：先让 AI 用自己的话复述它理解的任务意图，只有你确认正确后才开始执行。适合需求描述含糊、或希望先对齐理解再让 AI 动代码的场景。

```text
/dev-pre-check 帮我加个邮箱密码登录功能
```

不带参数时弹出输入框补填需求原文。

五个 `dev-*` 命令均支持在同一次提交中附带宿主接纳的图片与文件。例如输入 `/dev-fix 根据截图排查布局错位` 后，在输入区选择截图并提交；也可混合提交图片和需求文件。只提交附件时仍先补问任务，取消或未填写不会开始执行。

原生附件按选择顺序进入首次只读理解；修正后重新分析、补充后开工与最终执行继续使用同一组已存储引用，不重新上传或把文件内容/base64 展开为提示词。附件属于待分析材料，不改变确认前只读要求。图片数量限制、文件上传凭据的会话校验和附件存储错误沿用宿主处理；没有交互界面时仍不能跳过确认。格式是否可被读取或理解取决于宿主与所选模型，附件传递成功不等于模型理解正确。

### 流程

1. **读取指导** — 原生服务读取当前 `prompt-check` 与 `sol-decision-council`，组合用户原始 prompt；不可用时提示原因并使用新版内置流程
2. **先探索再复述** — 复述前要求用只读工具确认真实代码（入口文件、现有实现、相关测试、项目约定）；不臆测路径、接口签名与既有行为
3. **只分析不执行** — 禁止文件写入、依赖安装、构建、测试、Git 写操作及写入类工具，不输出代码/补丁/具体实施方案
4. **不确定项当场提问** — 用 `dev_ask` 把「会影响实现方向、又无法从代码或需求推出」的关键不确定项做成「题目 + 2-4 个选项」一次性问完
5. **输出需求报告** — 随包技能及内置流程均使用：已核实的现状(相关文件) / 重新复述用户 prompt / 试图解决的问题或用户目标 / 不确定之处 / 一句话概括
6. **用户确认** — 代理在主对话输出报告后停止，由命令提供确认卡；确认卡仅供选择，不重复展示报告正文，也不让技能自行再弹一遍最终确认

   | 选择 | 行为 |
   |---|---|
   | 是 — 意图正确，开始执行 | 发送「原始 prompt + 已确认的意图复述」开始真正的工作 |
   | 是 + 补充 — 补充说明后直接开工 | 输入补充说明 → 并入已确认意图 → 直接开工，不再复述 |
   | 否 — 意图不正确 | 输入修正说明 → 重新复述 → 再次确认（可循环） |
   | 在确认卡选择取消或使用宿主放弃入口 | 结束，命令不发送执行提示词 |

7. **开始工作** — 原始任务与已确认意图一并发给代理，按原任务类型和授权范围自主执行，不重复要求确认实施计划；确认后由代码读取 `task-report-generator` 并注入执行提示词，按统一结构输出最终报告；只有新的重大不确定项、破坏性操作、未授权外部写入或范围变化需要再问

确认卡中直接输入文字沿用原有行为：作为已确认的补充说明，直接开工；若需要重新分析，请选择「否」。放弃补充/修正输入会返回确认卡。取消入口和快捷键由宿主客户端决定；本次 Web 验收中 Esc 未取消问题卡，应使用卡片的取消选项或「放弃整组问题」按钮。没有交互界面时返回无法确认意图的错误，不自动视为用户同意。

### 超时策略

通过本次输入消息标识关联分析轮次，仅在宿主报告该轮成功完成时接纳最终文本；中断、输出截断、失败及工具调用中的片段不作为完整报告。每 500 毫秒检查代理是否空闲；代理空闲时等待上限 20 分钟；代理忙碌（执行工具、或在 `dev_ask` 上等作答）时不计超时，整个复述环节最多等 30 分钟。超时后弹出「重试 / 取消」供你决定。

## `/perf-deep-optimize`

将 `deep-optimize` 技能包装为「本地前置问卷 + 只读源码探查与特殊业务约束确认 → 确认后执行优化」的两阶段命令。

```text
/perf-deep-optimize
/perf-deep-optimize 优化解析器热路径并降低峰值内存
```

不带参数时不弹目标输入框，直接以当前项目整体为目标进入前置问卷；同样支持随命令附带图片和文件。

### 流程

1. **本地前置问卷（DSH 提问卡片，零模型 Token）** — 触发命令后由插件本地直接弹出 2 题问卷（支持自由输入或放弃取消），并将选中项的标签与详情说明一并拼入提示词：
   - **优化取向**：性能与内存平衡（推荐） / 速度优先（空间换时间） / 内存优先（省空间为主）
   - **改动深度**：仅优化内部实现（推荐，兼容 Public API 与输入/输出数据格式） / 可改 Public API（兼容输入/输出数据格式） / 允许彻底重构（功能目标不变）
2. **只读通读源码** — 代理不再重复询问前两题，直接只读通读源码排查与性能算法无关的特殊业务逻辑或硬性约束（如刻意 `sleep`、节流/退避、固定顺序/校验/限流护栏等）。
3. **特殊业务约束确认（`dev_ask`，0 ~ N 题）** — 若发现上述特殊位置，逐项点明文件路径与当前行为，询问「遵守原逻辑（推荐）」或「允许突破限制」；无此类位置则直接跳过。
4. **开工确认与执行** — 汇总全部边界并经 `dev_ask` 确认（「确认开工 / 调整边界 / 取消优化」）；确认开工后通过原生技能服务读取最新 `deep-optimize` 与 `task-report-generator`（准备阶段不加载），用户已确认的边界优先级高于技能默认红线，完成后按 `task-report-generator` 输出最终交付报告并纳入 `deep-optimize` 阶段 6 的量化对比与分支结论；中途取消则不做任何改动。

命令等待期间若被宿主中断（例如刷新页面、切换会话、再次发送消息），命令会明确报「意图确认前被中断」，不会误报为「已取消」；只有你主动选择取消才会显示取消。

### `/dev-resume` 恢复确认

完整报告已生成、确认尚未完成时，如果命令被中止，可在同一宿主进程的原会话运行：

```text
/dev-resume
```

恢复会打开新的确认卡，仅展示原命令、任务、工作目录、报告生成时间及「主对话中的上次报告未重新核实」提示，报告正文继续在主对话中查看。内部保留完整报告、已纳入报告的修正和原始附件，不重复上传，也不自动重新请求报告；需要更新时选择「否」重新分析。接受后复用完整报告，按原命令职责投递一次执行消息，「是 + 补充」并入说明后开工，取消或放弃整组确认清除记录。

工作目录变化、新用户输入或其他命令会使旧报告失效；再次恢复时先重新分析并产生新报告，再要求确认。中止调用的迟到答案不能执行任务；同一会话只能有一个正在等待的确认流程。读取或滚动报告不表示同意。

每个会话只保留最近一次任务，插件最多保留 32 个会话的记录，达到上限时清除最早记录。新任务替换旧任务，成功投递、取消、会话销毁或插件卸载均清除记录。没有完整报告、已经消费或记录不存在时会明确要求重新发起原任务命令；`/dev-resume` 不接受新任务文字或附件。宿主重启、插件重载、跨会话及执行阶段恢复不在支持范围内，不从聊天历史猜测任务，不新增磁盘存储。

## Dev 命令

四个命令对应四类高频任务，都复用与 `/dev-pre-check` 相同的 Skill 优先、提示降级及确认流程。命令参数就是任务原文，不带参数时才弹一次输入框；项目语言、测试命令、lint 命令由项目探测自动补齐。

| 命令 | 用途 | 提示词中的身份 |
|---|---|---|
| `/dev-feat` | 新功能实现 | 资深 <项目语言> 工程师 |
| `/dev-fix` | 问题修复 | 资深 <项目语言> 调试工程师 |
| `/dev-refactor` | 重构 | 资深 <项目语言> 工程师 |
| `/dev-test` | 测试补充 | 资深测试工程师 |

### 提示词结构

确认后保留原任务与已确认意图，再补充必要的真实代码探索要求、任务身份与职责、未说明验收标准时的默认收尾基线。需求理解的主要内容维护在 `prompt-check`，代码只保留命令交互边界、任务类型差异和不可用时的保底文本。

```markdown
[dev-feat] 实现邮箱密码登录接口

## 任务（原始描述）
实现邮箱密码登录接口

## 已确认的任务意图
（你确认过的复述原文）
意图已确认，沿用需求理解阶段的指导，按本命令的任务类型执行，不重复启动确认流程。

## 探索要求（先只读探查，再动手）
动手前必须先看真实代码；实施计划里引用的文件与符号都必须是本轮真实读到的。
- 用 read / grep / glob 等只读工具确认：入口文件、现有实现、相关测试、项目约定与配置。
- 不臆测文件路径、接口签名、依赖与既有行为。
- 相关概念在代码库中确实不存在时，明确写出「未发现」并交代检索范围（搜了什么、覆盖哪些目录）。
- 探查到足以支撑产出为止，不做与任务无关的全库通读。

## 身份与职责
你是资深 TypeScript 工程师。
- 在已确认的需求和授权范围内自主实施，不重复要求确认实施计划；新的重大不确定项或超出范围时再询问
- 只实现任务要求的功能，不顺手重构无关代码
- 保持现有公共 API 兼容，不为假设性需求添加抽象层

## 验收标准
以下为默认收尾验收基线；任务描述中另有明确验收标准时，以任务描述为准。
- 运行 pnpm test 确认全部测试通过、无回归
- 运行 pnpm lint 符合代码规范
```

各命令的职责差异：

| 命令 | 额外职责 | 额外验收项 |
|---|---|---|
| `/dev-feat` | 已确认范围内自主实施、不做无关重构、保持 API 兼容 | — |
| `/dev-fix` | 只读探查定位根因、不掩盖症状、补复现测试 | 复现测试修复前失败、修复后通过 |
| `/dev-refactor` | 行为与 API 签名不变、先指出具体结构性问题 | 对外行为与 API 不变 |
| `/dev-test` | 覆盖成功/边界/错误分支、断言明确 | 三类分支全覆盖且通过 |

## `dev_ask` 结构化提问

`dev_ask` 加载后默认供模型直接调用，适用于普通对话中的需求澄清、方案取舍、用户偏好和分轮追问，不依赖 `/dev-pre-check`。它是工具而非斜杠命令，保持 model-only，不能通过其他工具间接调用。

- 每题 2-4 个选项，默认互斥单选；需要逐项预览并选择可组合事项时设置 `multiSelect: true`，每项仍需 label 与 description；推荐项放第一位并在 label 末尾加「（推荐）」
- 自动提供自由输入与放弃入口，快捷键沿用宿主客户端
- 每轮一次问完前置条件已明确的问题，收到答案后再问依赖这些答案的下一轮
- 没有交互界面时不弹问卷，模型应把待决问题写入文字说明
- 未作答不代表同意推荐项，作答也不等于授权执行未被要求的操作

未指定 `multiSelect` 或设置为 `false` 时，每题的 `answer` 仍为 `string|null`，自由文本优先于单选标签。设置为 `true` 后，已作答的 `answer` 为 `{ selected: string[], custom?: string }`：保留全部所选标签，补充文本可同时存在；仅填补充时 `selected` 为空数组。空选择且无有效补充、跳过或缺失答案仍为 `null`，整体取消、中止和无交互界面仍返回 `cancelled: true`。

例如，选择「功能甲」「功能乙」并补充「先做接口」会返回 `answer: { selected: ["功能甲", "功能乙"], custom: "先做接口" }`，文本结果也展示两项及补充。只需普通多选时可使用 DSH 原生 `ask_user_question`；`dev_ask` 的多选适用于同时需要逐项 Markdown 预览的场景。

### 选项预览

选项可带 `preview` 字段（Markdown），卡片右侧面板展示当前高亮项的预览，宽屏左右分栏、窄屏上下排列。

- 支持标题、列表、表格、行内代码与代码块
- ASCII 结构图、代码、配置请放进代码块以保留缩进与对齐
- 鼠标移动到选项、键盘聚焦或点击选项时预览同步切换；某项无 preview 时右栏收起
- 多选时预览与勾选集合独立，可查看未选项或取消勾选后的说明；聚焦或移动鼠标不改变选择，不触发提交，勾选和提交沿用宿主交互

实现上，`preview` 被合并进带专属标识的问题级 `detail` 字段（DSH 服务端 schema 不接受选项级 preview），由客户端插件解析渲染成右侧面板。其他普通问题详情中的「选项 1」等标题保留为正文，不会被当作预览拆分或隐藏。

## `dev_todo` 任务清单与每轮动态提醒

### `dev_todo` 工具与 `/dev-todos`

- 支持 `create`（单条 `subject` 或 `tasks[]` 批量创建）、`update`（状态/标题/说明/`activeForm`/`addBlockedBy`/`removeBlockedBy` 与循环依赖拦截）、`list`、`get`、`delete`（软删除）、`clear`（清空并重置编号）。
- **会话级持久化与原生面板同步**：变更时写入 `plugin:dev-workflow/dev-todo`（`ignorable: true`）会话插件记录以支持恢复与 fork，并同步写入 DSH 原生 `todo/write` 事件驱动输入框上方 TodoPanel；`lib/client.js` 会为已完成项补充灰色 + 删除线样式（`#id` 不加删除线）。
- 可随时运行 `/dev-todos` 查看当前会话完整清单（按进行中 / 待办 / 已完成分组）。

### 每轮动态上下文提醒（`turn-reminders`）

通过 DSH 标准的 `agent/pre-step` waterfall（`{ prepend: true }`）在包含用户新输入（`source.kind === "user"`）的 step 末尾追加一条 `source.kind = "dev-workflow-reminders"`、`form: "snapshot"` 的 `<system-reminder>` 消息：

- **零破坏 Prompt Cache**：完全不修改 `systemPrompt`，仅在用户消息后追加可折叠的 context 灰条；工具结果步与纯内部上下文步不重复注入。
- **内置两项提醒**：
  1. **Todo 状态提醒**：实时读取当前会话的 `dev_todo` 状态（空 / 未完成 / 全部完成），防范只在首轮维护、中途转向未同步改写旧单、上一任务全完成后新需求未先 `clear` 再建单三大注意力漂移问题；同时在新一轮自动重同步原生 TodoPanel。
  2. **模糊澄清提醒**：遇到任意模糊、不明确或存在多路径的内容时禁止臆测，优先调用 `dev_ask` 确认；强调“查清代码/运行现状与替新需求做决策分开”。

## 追加系统提示词

`prompts/APPEND_SYSTEM.md` 在插件加载时注册为一个独立的 prompt section，追加到系统提示词末尾，原有提示词逐字保留。

`appendSystem` 默认为 `true`。若已有个人或组织规则，可在 profile 的 `cordis.patch.yml` 为插件配置 `false`，保留五个任务命令、`/dev-resume`、`dev_ask` 和九个内置 Skill：

```yaml
- id: dev-workflow
  config:
    appendSystem: false
```

配置按宿主的配置更新及插件重新加载流程生效；重新设为 `true` 或移除该配置项即可恢复默认追加。值必须是布尔值，字符串 `"false"` 等无效值会明确报错。该开关只控制本插件的追加 section，不删除历史消息、不修改 Skill 正文，也不解除 `/dev-*` 的意图确认要求；不保证在途命令能无中断切换。

使用新版八节规则：基本原则、思考流程、执行流程、编码规范、Debug 规范、Git 规范、最终报告、最高优先级。思考流程包含「轻量实测与零污染规范」；最终报告要求结果、自我 Review 和可观察的前后对比；未验证的预期必须标明。全文见 [`prompts/APPEND_SYSTEM.md`](prompts/APPEND_SYSTEM.md)，不包含本机路径或额外配置引用。

实现要点：

- 注册在 `DEPLOYMENT_PERSONA_SUFFIX` 之后一位，即提示词最末尾
- `interpolate: false`，文件里的 `{{...}}` 不会被当成提示词变量解析
- 不设 `complete`，因此不会替换整段系统提示词
- 注册归属插件上下文，卸载时自动清理，HMR 重载不报重复
- 全局规则在插件加载时读取；修改该文件需要重新加载插件，与 Skill 正文的按次读取不同

> 若使用内置 `minimal` agent preset（其 persona 设了 `complete: true`），整段系统提示词被替换，追加内容不会出现。默认的 `standard` preset 不受影响。

## 目录结构

```
dsh-dev-workflow/
├── package.json                 # 包元数据与 DSH 配置
├── package-lock.json            # CI 与发布使用 npm ci
├── cordis.patch.yml             # bundle 插入声明
├── .github/workflows/
│   ├── ci.yml                   # push/PR 到 main 触发测试
│   ├── publish.yml              # 推送 v* tag 触发 npm 发布
│   └── release.yml              # 推送 v* tag 创建 GitHub Release
├── .version/
│   ├── UNRELEASED.md            # 未发布变更
│   └── RELEASE-v0.14.0.md         # 版本日志，同时作为 Release 正文
├── prompts/
│   └── APPEND_SYSTEM.md         # 追加到系统提示词末尾的全局规则
├── skills/
│   ├── prompt-check/SKILL.md     # 需求理解与确认的主要指导
│   ├── sol-decision-council/SKILL.md # 太阳议会决策方法论
│   ├── task-report-generator/SKILL.md # 最终交付报告结构
│   ├── project-audit-review/SKILL.md
│   ├── issue-to-pr/SKILL.md
│   ├── blackbox-test/SKILL.md
│   ├── deep-optimize/SKILL.md
│   ├── pr-review-merge/SKILL.md
│   └── project-feature-discovery/SKILL.md
├── lib/
│   ├── index.js                 # 插件入口：注册命令、工具、技能、提示词 section
│   ├── append-system.js         # 追加系统提示词
│   ├── skills.js                # 原生 Skill 注册与分阶段技能读取
│   ├── pre-check.js             # /dev-pre-check 意图校验
│   ├── perf-deep-optimize.js    # /perf-deep-optimize 深度性能优化
│   ├── pending-intent.js        # 会话内待确认任务与一次性恢复
│   ├── dev-prompts.js           # 四个 dev 命令
│   ├── dev-ask.js               # dev_ask 工具定义与校验
│   ├── ask.js                   # 提问封装：映射到 DSH userQuestions
│   ├── prompts.js               # 确认边界、执行提示词与内置保底文本
│   ├── session-utils.js         # 项目探测与默认验收标准
│   └── client.js                # 客户端半：选项预览右侧面板
└── test/
    ├── commands.test.mjs        # 命令与意图确认流程
    ├── perf-deep-optimize.test.mjs # /perf-deep-optimize 本地问卷与两阶段流程
    ├── attachments.test.mjs     # 真实命令注册与附件接纳、传递、拒绝边界
    ├── resume.test.mjs          # 中止恢复、报告完整性与一次性确认
    ├── skills.test.mjs          # 原生注册、优先级、正文重读与不可用处理
    ├── tool-schema.test.mjs     # 工具 schema 与输出校验
    ├── client.test.mjs          # 客户端渲染逻辑
    ├── append-system.test.mjs    # 提示词追加语义
    └── version.test.mjs         # 版本日志完整性与 commit 覆盖
```

## 开发

```bash
npm ci
npm test
for f in lib/*.js test/*.mjs; do node --check "$f"; done
npm pack --dry-run
```

九套测试覆盖命令流程、深度性能优化、原生附件、确认恢复、Skill 注册与读取、工具 schema、客户端渲染、提示词追加语义及版本日志完整性。打包预览应包含 `lib/*.js`、`prompts/APPEND_SYSTEM.md`、`cordis.patch.yml` 与九个 `skills/<name>/SKILL.md`，不能仅凭仓库存在这些文件就判定安装包完整。

v0.14.0 适配 DSH `0.4.0-rc.1` 与 `@deepseek-ai/cordis ~4.3.0`，升级全部 `@deepseek-ai/dsh-*` 依赖与测试 fixture；本地十套自动化测试与 `npm pack --dry-run` 通过。

v0.13.0 适配 DSH `0.3.0-rc.5`，升级全部 `@deepseek-ai/dsh-*` 依赖与测试 fixture，并在 `README.md` 折叠历史版本兼容表（默认仅展示最新版）；本地十套自动化测试与 `npm pack --dry-run` 通过。

v0.12.0 同步 `pi-dev-workflow` v0.20.1：新增 `dev_todo` 工具与 `/dev-todos` 命令（会话持久化 + 原生 TodoPanel 同步与已完成删除线增强）、不破 Prompt Cache 的每轮动态提醒钩子（`agent/pre-step`），并同步 `dev_ask`、`APPEND_SYSTEM.md` 与工作流提示词；本地十套自动化测试与 `npm pack --dry-run` 通过。

v0.11.2 修复 `/perf-deep-optimize` 选中推荐项时因宿主剥离「（推荐）」后缀导致提示词丢失选项详情的问题；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.11.1 修复 `/dev-pre-check`、`/perf-deep-optimize` 等长耗时命令在 DSH `0.3.0-rc.4` 下阻塞 `SubmitMachine` 导致输入框残留命令文本且卡死的问题；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.11.0 新增 `/perf-deep-optimize` 深度性能优化两阶段命令（本地直出前置问卷附带选项详情 + 只读源码探查与特殊业务约束确认 + `deep-optimize` / `task-report-generator` 执行与报告），并对齐九个随包技能至最新规范；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.10.2 更新追加系统提示词中的全局规则，新增「轻量实测与零污染规范」；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.10.1 扩充九个随包技能 `description` 的中英文触发说法并细化负向边界；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.10.0 重写九个随包技能的 `description` 以聚焦触发路由与负向边界，测试改用 YAML 解析 frontmatter；本地九套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.9.0 更新 `task-report-generator` 并新增 `sol-decision-council` 随包技能，复述阶段注入 `sol-decision-council`、确认执行后注入 `task-report-generator`；本地八套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.8.0 新增四个随包技能并适配 DSH `0.3.0-rc.4` 与 cordis `~4.2.1`，同步依赖声明、测试 fixture 与版本说明；本地 `npm ci`、八套自动化测试、语法检查与 `npm pack --dry-run` 通过。

v0.4.0 的官方 Web 验收覆盖混合附件的修正、补充与执行，同进程确认恢复，以及多选点击、键盘预览、窄屏长内容和多行补充提交。验收使用本地确定性模型，未验证真实模型或其他客户端；最终独立鼠标悬停复验因浏览器审批超时未完成，相关移动事件由客户端回归测试覆盖。完整记录见 [v0.4.0 发布说明](https://github.com/cherish-ltt/dsh-dev-workflow/releases/tag/v0.4.0)。

本地自动化检查不等同于真实模型行为或所有宿主客户端验收；CI 和发布结果以对应工作流的实际状态为准。

## CI 与发布

| 工作流 | 触发 | 行为 |
|---|---|---|
| `ci.yml` | push / PR 到 `main` | Node 22 与 24 双版本：`npm ci` → 语法检查 → `npm test` |
| `publish.yml` | 推送 `v*` tag | 校验 tag 与 `package.json` 版本一致 → 测试 → 包内容预览 → `npm publish` |
| `release.yml` | 推送 `v*` tag | 读取 `.version/RELEASE-<tag>.md` 作为正文创建 GitHub Release |

发布使用 npm [Trusted Publishing](https://docs.npmjs.com/trusted-publishers)（GitHub OIDC），仓库中不保存长期 token。

### 发布步骤

1. 按独立任务分批提交功能、测试和文档，每批先审查 diff，不混入无关文件。
2. 编写 `.version/RELEASE-v0.3.0.md`，列出上一标签以来的真实提交；版本说明不列发布提交自身。使用 `npm version 0.3.0 --no-git-tag-version` 同步包版本和 lockfile，不提前生成标签。
3. 完成适用测试、语法检查和 `npm pack --dry-run`，核实安装包内容；将版本号与版本说明作为独立发布提交。
4. 确认发布提交、分支和工作区状态正确后，创建 annotated tag 并推送。例如从已确认的 `main` 发布：

   ```bash
   git tag -a v0.3.0 -m "v0.3.0"
   git push origin main
   git push origin refs/tags/v0.3.0
   ```

5. 分别检查 CI、npm 发布和 GitHub Release 的实际结果。推送标签会触发公开 npm 发布与 GitHub Release 创建，两个发布工作流独立运行；标签推送成功或 Release 存在，不代表 npm 已发布成功。

`publish.yml` 要求：npm 包已存在且已配置 Trusted Publisher（GitHub 仓库 `cherish-ltt/dsh-dev-workflow`、工作流文件 `publish.yml`、环境 `npm`）；`repository.url` 与仓库地址一致；Runner 为 GitHub 托管；Node >= 22.14.0、npm >= 11.5.1。

## License

双协议并行，任选其一：

- [MIT](./LICENSE-MIT)
- [Apache-2.0](./LICENSE-APACHE)

SPDX 标识：`MIT OR Apache-2.0`
