/**
 * dsh-dev-workflow：把 pi-dev-workflow 的 /dev-pre-check、/dev-feat、/dev-fix、
 * /dev-refactor、/dev-test 与 dev_ask 工具移植到 DSH。
 */

import { devTypes, runDevCommand } from "./dev-prompts.js";
import { createDevAskTool } from "./dev-ask.js";
import { createDevTodoStore, createDevTodoTool, registerDevTodosCommand } from "./dev-todo.js";
import { PERF_COMMAND, runPerfDeepOptimize } from "./perf-deep-optimize.js";
import { runPreCheck } from "./pre-check.js";
import { registerAppendSystem } from "./append-system.js";
import { registerBundledSkills } from "./skills.js";
import { createPendingIntents } from "./pending-intent.js";
import { registerTurnReminders } from "./turn-reminders.js";

export const name = "dev-workflow";

export const inject = ["commands", "tools", "systemPrompt"];

export const Config = {
	"~standard": {
		version: 1,
		vendor: "dev-workflow",
		validate(config = {}) {
			if (config === null || typeof config !== "object" || Array.isArray(config)) {
				return { issues: [{ message: "插件配置必须是对象" }] };
			}
			if (config.appendSystem !== undefined && typeof config.appendSystem !== "boolean") {
				return { issues: [{ message: "appendSystem 必须是布尔值", path: ["appendSystem"] }] };
			}
			return { value: config };
		},
	},
};

const PRE_CHECK = {
	command: "dev-pre-check",
	description: "(pre-check) 先让 AI 复述任务意图并确认，确认正确后再开始真正的工作",
};

function report(outcome) {
	if (outcome.noUi) return { kind: "error", text: "当前会话没有交互式界面，无法确认意图" };
	if (outcome.aborted) return { kind: "error", text: "命令在意图确认前被中断；完整报告已生成时，可在原会话运行 /dev-resume 重新确认，否则请重新发起原命令。" };
	if (outcome.changed) return { kind: "error", text: "工作目录或会话输入已变化，请运行 /dev-resume 重新分析后再确认。" };
	return { kind: "success", text: outcome.notices.join("\n") };
}

/**
 * 供后台任务完成时通知观察者（测试可监听以等待后台工作流收敛，不影响宿主命令立即返回）。
 */
export const WORKFLOW_SETTLED_EVENT = "dev-workflow/settled";

function runPending(ctx, agent, pending, tasks) {
	const { state, signal } = pending;
	const runCommandId = state.runCommandId;
	let outcome;
	const task = (async () => {
		let result;
		try {
			if (state.command === PRE_CHECK.command) {
				outcome = await runPreCheck(ctx, agent, "", signal, state.attachments, pending);
			} else if (state.command === PERF_COMMAND.command) {
				outcome = await runPerfDeepOptimize(ctx, agent, "", signal, state.attachments, pending);
			} else {
				outcome = await runDevCommand(ctx, agent, "", signal, devTypes().find((type) => type.command === state.command), state.attachments, pending);
			}
			result = report(outcome);
			return result;
		} catch (error) {
			ctx.logger?.warn?.("dsh-dev-workflow: /%s 后台执行异常：%o", state.command, error);
			result = { kind: "error", text: error instanceof Error ? error.message : String(error) };
			return result;
		} finally {
			pending.finish(outcome);
			if (tasks.get(agent.session) === task) tasks.delete(agent.session);
			ctx.emit(WORKFLOW_SETTLED_EVENT, agent.session, result, runCommandId);
		}
	})();
	tasks.set(agent.session, task);
	return task;
}

/**
 * 后台启动长耗时工作流，让斜杠命令 RPC 立即返回 success，从而及时清空 DSH 输入框并解除提交锁。
 * 入口同步校验 userQuestions 服务：无交互界面时直接返回 error，保留草稿和附件。
 */
function launchPending(ctx, agent, pending, startNotice, tasks) {
	if (ctx.get("userQuestions") === undefined) {
		pending.finish({ noUi: true });
		return { kind: "error", text: "当前会话没有交互式界面，无法确认意图" };
	}
	void runPending(ctx, agent, pending, tasks);
	return { kind: "success", text: startNotice };
}

function registerCommand(ctx, definition, records, tasks) {
	return ctx.commands.register({
		name: definition.command,
		description: definition.description,
		input: { hint: "任务描述，可附带图片和文件", attachments: true },
		handler(invocation) {
			// 不绑定命令单次 RPC 的 signal：命令会立即返回以释放 DSH 输入框，
			// 后续中断由 pending-intent 监听新消息、新命令、工作目录切换、会话销毁与插件卸载接管。
			const pending = records.begin(invocation.agent, definition.command, invocation.attachments, undefined, invocation.commandId);
			pending.state.task = invocation.rawInput.trim() || undefined;
			pending.state.runCommandId = invocation.commandId;
			return launchPending(ctx, invocation.agent, pending, `已启动 /${definition.command}`, tasks);
		},
	});
}

export function apply(ctx, { appendSystem = true } = {}) {
	const records = createPendingIntents(ctx);
	const tasks = new Map();
	const todoStore = createDevTodoStore(ctx);
	registerBundledSkills(ctx);
	registerCommand(ctx, PRE_CHECK, records, tasks);
	registerCommand(ctx, PERF_COMMAND, records, tasks);
	for (const type of devTypes()) {
		registerCommand(ctx, type, records, tasks);
	}
	ctx.commands.register({
		name: "dev-resume",
		description: "恢复当前会话最近一次完整待确认报告，重新确认后执行",
		handler(invocation) {
			if (invocation.rawInput.trim()) return { kind: "error", text: "/dev-resume 不接受新任务文字；请用原 dev 命令提交新的需求。" };
			const pending = records.resume(invocation.agent, undefined);
			if (pending.error) return { kind: "error", text: pending.error };
			pending.state.runCommandId = invocation.commandId;
			return launchPending(ctx, invocation.agent, pending, `已恢复 /${pending.state.command} 确认流程`, tasks);
		},
	});
	registerDevTodosCommand(ctx, todoStore);

	ctx.tools.register(createDevAskTool(ctx));
	ctx.tools.register(createDevTodoTool(todoStore));
	registerTurnReminders(ctx, todoStore);
	if (appendSystem) registerAppendSystem(ctx);
}
