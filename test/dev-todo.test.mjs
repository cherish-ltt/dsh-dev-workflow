/**
 * test/dev-todo.test.mjs — 验证 dev_todo 状态机、Session 持久化回放、原生 todo/write 同步、
 * DSH schema 校验、/dev-todos 命令与 turn-reminders 动态提醒钩子（不破坏 Prompt Cache）。
 */

import assert from "node:assert/strict";
import { Context } from "@deepseek-ai/cordis";
import CommandRuntime from "@deepseek-ai/dsh-commands";
import ToolRuntime, { assertSupportedJsonSchema, validateJsonSchemaValue } from "@deepseek-ai/dsh-tools";
import SessionStore, { pluginRecordOf } from "@deepseek-ai/dsh-session-store";
import SessionProjectionRegistry from "@deepseek-ai/dsh-session-projection";
import { SystemPrompt } from "@deepseek-ai/dsh-system-prompt";
import { buildSessionHeader, SessionId } from "@deepseek-ai/dsh-session";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import {
	applyDevTodoMutation,
	buildTodoTurnReminder,
	createDevTodoStore,
	createDevTodoTool,
	DEV_TODO_RECORD_TYPE,
	emptyState,
	registerDevTodosCommand,
	replayDevTodoFromSession,
	toNativeTodoItems,
} from "../lib/dev-todo.js";
import {
	buildAskClarificationReminder,
	buildTurnRemindersSection,
	registerTurnReminders,
	TURN_REMINDERS_SOURCE_KIND,
} from "../lib/turn-reminders.js";
import { createDevAskTool } from "../lib/dev-ask.js";
import { buildExecutionPrompt } from "../lib/prompts.js";
import { MemorySessionData } from "./memory-session-data.mjs";
import { installToolRoot } from "./tool-root.mjs";

let failures = 0;
function check(label, cond, extra = "") {
	if (cond) console.log("PASS", label);
	else {
		failures += 1;
		console.log("FAIL", label, extra);
	}
}

// 1. 纯状态机测试：create（单条/批量）、update、依赖环、delete、clear、get、list
let s = emptyState();
let out = applyDevTodoMutation(s, {
	action: "create",
	tasks: [
		{ subject: "调研现状", activeForm: "正在调研现状" },
		{ subject: "编写实现", description: "实现核心逻辑" },
		{ subject: "运行验证" },
	],
});
check("批量创建 3 条任务", out.changed && out.state.tasks.length === 3 && out.state.nextId === 4);
s = out.state;

out = applyDevTodoMutation(s, { action: "create", subject: "A", tasks: [{ subject: "B" }] });
check("create 拒绝同时传 subject 与 tasks[]", !out.changed && Boolean(out.error));

out = applyDevTodoMutation(s, { action: "update", id: 2, addBlockedBy: [1] });
check("update 追加依赖 #1", out.changed && out.state.tasks[1].blockedBy?.[0] === 1);
s = out.state;

out = applyDevTodoMutation(s, { action: "update", id: 1, addBlockedBy: [2] });
check("update 拦截循环依赖", !out.changed && /循环/.test(out.error ?? ""));

out = applyDevTodoMutation(s, { action: "update", id: 1, addBlockedBy: [1] });
check("update 拦截自依赖", !out.changed && /自身/.test(out.error ?? ""));

out = applyDevTodoMutation(s, { action: "update", id: 1, status: "in_progress" });
check("update 状态为 in_progress", out.changed && out.state.tasks[0].status === "in_progress");
s = out.state;

const nativeItems = toNativeTodoItems(s);
check(
	"原生 TodoPanel 格式含 #id 与 activeForm",
	nativeItems[0].content === "#1 调研现状 — 正在调研现状" && nativeItems[0].status === "in_progress",
	JSON.stringify(nativeItems),
);

out = applyDevTodoMutation(s, { action: "update", id: 1, status: "completed" });
s = out.state;
const nativeAfterDone = toNativeTodoItems(s);
check(
	"原生 TodoPanel 排序：未完成在前，已完成在后",
	nativeAfterDone[0].content.startsWith("#2 ") && nativeAfterDone[2].content === "#1 调研现状" && nativeAfterDone[2].status === "completed",
	JSON.stringify(nativeAfterDone),
);

out = applyDevTodoMutation(s, { action: "delete", id: 3 });
check("delete 软删除任务 #3", out.changed && out.state.tasks[2].status === "deleted");
s = out.state;

out = applyDevTodoMutation(s, { action: "list" });
check("list 默认隐藏 deleted", !out.text.includes("#3") && out.text.includes("#1") && out.text.includes("#2"));

out = applyDevTodoMutation(s, { action: "list", includeDeleted: true });
check("list includeDeleted 显示已删除项", out.text.includes("#3"));

out = applyDevTodoMutation(s, { action: "get", id: 2 });
check("get 返回任务详情", out.text.includes("#2") && out.text.includes("实现核心逻辑"));

// 2. 动态提醒文案（空 / 未完成 / 全部完成）
const emptyReminder = buildTodoTurnReminder(emptyState());
check("空清单提醒包含建单指引", emptyReminder.includes("当前待办清单为空") && emptyReminder.includes("dev_todo"));

const activeReminder = buildTodoTurnReminder(s);
check(
	"未完成清单提醒覆盖持续更新与中途转向",
	activeReminder.includes("仍有 1 项未完成") &&
		activeReminder.includes("中途改向") &&
		activeReminder.includes("delete`/`update`/`create"),
);

const allDoneState = applyDevTodoMutation(s, { action: "update", id: 2, status: "completed" }).state;
const doneReminder = buildTodoTurnReminder(allDoneState);
check(
	"全部完成提醒强制先 clear 再 create",
	doneReminder.includes("已全部完成") && doneReminder.includes("clear") && doneReminder.includes("create"),
);

const askReminder = buildAskClarificationReminder();
check(
	"模糊澄清提醒覆盖 dev_ask 与现状/决策分离",
	askReminder.includes("dev_ask") && askReminder.includes("不能让既有代码现状直接左右新任务的决策"),
);

out = applyDevTodoMutation(allDoneState, { action: "clear" });
check("clear 重置任务与 nextId", out.changed && out.state.tasks.length === 0 && out.state.nextId === 1);

// 3. 真实 DSH SessionStore 持久化、回放、原生 todo/write 同步与 schema 校验
const ctx = new Context();
await ctx.plugin(MemorySessionData);
await ctx.plugin(SessionProjectionRegistry);
await ctx.plugin(SystemPrompt, { personaPrefix: "" });
await ctx.plugin(SessionStore);
await ctx.plugin(CommandRuntime);
await ctx.plugin(ToolRuntime);
installToolRoot(ctx);

const store = createDevTodoStore(ctx);
const todoTool = createDevTodoTool(store);
assertSupportedJsonSchema(todoTool.output.schema);
check("dev_todo output schema 通过 DSH 支持性校验", true);

ctx.tools.register(todoTool);
registerDevTodosCommand(ctx, store);
registerTurnReminders(ctx, store);

const data = await ctx.sessionData.create(buildSessionHeader(SessionId("todo-session-1")));
const session = ctx.sessions.prepare(data, { mode: "create" });
await data.flush();
ctx.sessions.enter(session);
await ctx.sessions.announce(session);

const agent = { id: session.id, session };

const createRes = await todoTool.execute(
	{ action: "create", tasks: [{ subject: "步骤一" }, { subject: "步骤二" }] },
	{ agent },
);
const violations = validateJsonSchemaValue(todoTool.output.schema, createRes, "value");
check("dev_todo execute 返回值通过真实 DSH schema 校验", violations.length === 0, JSON.stringify(violations));

const events = session.snapshotEvents();
const pluginRecs = events.map(pluginRecordOf).filter((r) => r?.type === DEV_TODO_RECORD_TYPE);
const nativeWrites = events.filter((e) => e.type === "todo/write");
check("Session 日志写入 ignorable 插件记录", pluginRecs.length === 1 && pluginRecs[0].data.tasks.length === 2);
check("Session 日志同步写入原生 todo/write", nativeWrites.length === 1 && nativeWrites[0].data.todos.length === 2);

// 模拟重开会话回放
const replayed = replayDevTodoFromSession(session);
check("replayDevTodoFromSession 完整恢复任务与 nextId", replayed.tasks.length === 2 && replayed.nextId === 3);

// 验证 /dev-todos 命令
const cmd = ctx.commands.list(agent).find((c) => c.name === "dev-todos");
check("/dev-todos 命令已注册", Boolean(cmd));
const cmdOut = await ctx.commands.execute(agent, "/dev-todos", [], new AbortController().signal);
check("/dev-todos 返回当前任务概览", cmdOut?.result?.kind === "success" && cmdOut.result.text.includes("#1: 步骤一"), JSON.stringify(cmdOut));

// 4. 验证 agent/pre-step 每轮动态提醒注入
const userMsg = createUserMessage({ content: [{ type: "text", text: "继续做第二步" }], source: { kind: "user" } });
const controller = new AbortController();

const stepWithUser = await ctx.waterfall(
	"agent/pre-step",
	{ agent, messages: [userMsg], turn: 2, step: 1, signal: controller.signal, modelSelection: { provider: "p", model: "m" } },
	async () => ({ kind: "enter", messages: [userMsg] }),
);
check(
	"agent/pre-step 在用户输入后追加 system-reminder",
	stepWithUser.kind === "enter" &&
		stepWithUser.messages.length === 2 &&
		stepWithUser.messages[1].source.kind === TURN_REMINDERS_SOURCE_KIND &&
		stepWithUser.messages[1].source.form === "snapshot" &&
		stepWithUser.messages[1].content[0].text.includes("<system-reminder>") &&
		stepWithUser.messages[1].content[0].text.includes("仍有 2 项未完成") &&
		stepWithUser.messages[1].content[0].text.includes("本轮澄清确认提醒（dev_ask）"),
	JSON.stringify(stepWithUser.messages[1]),
);

// 新一轮应触发一次原生 todo/write 重同步（防止原生 turn/start 清空前端面板）
const nativeWritesAfterNewTurn = session.snapshotEvents().filter((e) => e.type === "todo/write");
check("新 turn 用户输入时自动重同步原生 todo/write 面板", nativeWritesAfterNewTurn.length === 2);

// 工具结果步（无 source.kind === 'user'）不重复注入提醒
const toolStepMsg = createUserMessage({ content: [{ type: "text", text: "runtime" }], source: { kind: "runtime-context" } });
const stepWithoutUser = await ctx.waterfall(
	"agent/pre-step",
	{ agent, messages: [toolStepMsg], turn: 2, step: 2, signal: controller.signal, modelSelection: { provider: "p", model: "m" } },
	async () => ({ kind: "enter", messages: [toolStepMsg] }),
);
check(
	"非用户输入步不重复注入提醒",
	stepWithoutUser.kind === "enter" && stepWithoutUser.messages.length === 1,
);

// 5. 验证 dev_ask 文案与工作流执行提示词同步
const askTool = createDevAskTool(ctx);
check("dev_ask 描述包含现状与需求决策分开原则", askTool.description.includes("查清现状与需求决策分开"));

const execPrompt = buildExecutionPrompt("实现新功能", "已确认意图");
check(
	"buildExecutionPrompt 包含 todo 工具防遗忘纪律",
	execPrompt.includes("dev_todo") && execPrompt.includes("先 `clear` 清空旧清单"),
);

// 验证 buildTurnRemindersSection 直接组合输出
const combined = buildTurnRemindersSection(session, store);
assert.ok(combined.includes("本轮 Todo 状态提醒") && combined.includes("本轮澄清确认提醒"));
console.log("PASS buildTurnRemindersSection 组合两项提醒");

await ctx.fiber.dispose();

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
