/**
 * 每轮动态上下文提醒钩子（对标 pi-dev-workflow 的 extensions/turn-reminders.ts）。
 *
 * 通过 DSH 标准的 `agent/pre-step` waterfall（`{ prepend: true }`）在包含用户新输入
 * （`source.kind === "user"`）的 step 末尾追加一条 `<system-reminder>` snapshot 消息：
 * - 不修改 systemPrompt，完整保留 Prompt Cache 前缀命中；
 * - 紧贴本轮用户 prompt 末尾，防止模型在多轮对话中注意力漂移；
 * - 在 DSH Chat UI 中自动渲染为可折叠的标准 context 灰条。
 *
 * 当前内置两项提醒：
 *   1. Todo 清单状态提醒：实时读取当前会话的 dev_todo 状态（空 / 未完成 / 全部完成），
 *      防范只在首轮维护、中途转向不改旧单、新任务不先 clear 再建单三大问题。
 *   2. 模糊内容澄清提醒：遇到模糊、不明确或存在多路径时禁止臆测，优先调用 dev_ask 确认。
 */

import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { buildTodoTurnReminder } from "./dev-todo.js";

export const TURN_REMINDERS_SOURCE_KIND = "dev-workflow-reminders";

export function buildAskClarificationReminder() {
	return [
		"## 本轮澄清确认提醒（dev_ask）",
		"- 遇到任意模糊、不明确、缺少关键约束或存在多种合理实现路径的内容时，**禁止自行猜测或拍板**，先向用户确认后再动手。",
		"- 提问优先级：优先调用 `dev_ask` 结构化提问（支持单选、`multiSelect: true` 多选与预览）；若 `dev_ask` 不可用，则使用其他可用的 ask 类工具；无交互界面或均不可用时，改用简洁清晰的纯文本提问并等待回复。",
		"- 能自己查清的先自己查清，但前提仅限于摸清代码与运行现状，**不能让既有代码现状直接左右新任务的决策，尤其不能用旧文档直接约束或替新 prompt 拍板**；只要涉及需求取舍或拿捏不准的地方，必须直接向用户提问确认。",
	].join("\n");
}

export function buildTurnRemindersSection(session, todoStore) {
	const parts = [];
	const todoState = todoStore.getState(session);
	const todoReminder = buildTodoTurnReminder(todoState)?.trim();
	if (todoReminder) parts.push(todoReminder);

	const askReminder = buildAskClarificationReminder().trim();
	if (askReminder) parts.push(askReminder);

	return parts.join("\n\n");
}

export function createTurnReminderMessage(text) {
	const safeText = text.replace(/<\/system-reminder\s*>/gi, (tag) => tag.replace("</", "<\\/"));
	return createUserMessage({
		content: [{ type: "text", text: `<system-reminder>\n${safeText}\n</system-reminder>` }],
		source: {
			kind: TURN_REMINDERS_SOURCE_KIND,
			form: "snapshot",
			sections: [{ name: TURN_REMINDERS_SOURCE_KIND, text: safeText }],
		},
	});
}

/**
 * 注册每轮动态上下文提醒监听器：
 * 仅在进入本步的消息中包含真实用户输入（`source.kind === "user"`）时追加提醒，
 * 工具结果步与纯内部上下文步不重复注入。
 * 同时在新一轮开始时重同步原生 TodoPanel（因原生 `todos` 投影在 `turn/start` 会归零）。
 */
export function registerTurnReminders(ctx, todoStore) {
	return ctx.on(
		"agent/pre-step",
		async ({ agent, signal }, next) => {
			const decision = await next();
			if (decision.kind === "reject" || signal?.aborted) return decision;
			const hasUserInput = decision.messages.some((message) => message.source?.kind === "user");
			if (!hasUserInput) return decision;

			todoStore.resyncPanelIfNonEmpty(agent?.session);

			const section = buildTurnRemindersSection(agent?.session, todoStore);
			if (!section) return decision;

			return {
				...decision,
				messages: decision.messages.concat(createTurnReminderMessage(section)),
			};
		},
		{ prepend: true },
	);
}
