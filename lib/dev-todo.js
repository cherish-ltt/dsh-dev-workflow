/**
 * dev_todo 工具：从 pi-dev-workflow 的 extensions/dev-todo.ts 移植。
 *
 * - 支持 create（单条或 tasks[] 批量）、update（status/subject/description/activeForm/addBlockedBy/removeBlockedBy + 循环依赖拦截）、
 *   list、get、delete（软删除）、clear。
 * - 状态按会话持久化：优先写入 DSH `plugin:dev-workflow/dev-todo` 插件记录（ignorable，支持会话恢复与 fork），
 *   并在每次变更时同步写入原生 `todo/write` 事件，直接驱动 DSH 输入框上方原生 TodoPanel。
 * - 导出 `buildTodoTurnReminder` 与 `readDevTodoState`，供 `lib/turn-reminders.js` 在每轮 `agent/pre-step` 中实时注入状态提醒。
 */

import { defineTool, ToolContextUnavailableError } from "@deepseek-ai/dsh-tools";
import { appendPluginRecord, pluginRecordOf } from "@deepseek-ai/dsh-session-store";

export const DEV_TODO_TOOL_NAME = "dev_todo";
export const DEV_TODO_COMMAND_NAME = "dev-todos";
export const DEV_TODO_RECORD_TYPE = "plugin:dev-workflow/dev-todo";

const STATUSES = ["pending", "in_progress", "completed", "deleted"];
const ACTIONS = ["create", "update", "list", "get", "delete", "clear"];

export const DEV_TODO_DESCRIPTION = [
	"内置多步骤任务清单工具，用于跨多轮对话规划和追踪执行进度，结果持久化在当前会话并在输入框上方实时展示。",
	"",
	"操作：",
	"- create：传 subject 创建单条，或传 tasks[] 一次批量创建多条独立任务。",
	"- update：传 id 及变更字段（status / subject / description / activeForm / addBlockedBy / removeBlockedBy）。",
	"- list：查看当前任务（默认隐藏 deleted，可按 status 过滤）。",
	"- get：按 id 查看单条任务详情。",
	"- delete：按 id 标记为 deleted（软删除）。",
	"- clear：清空全部任务并重置编号（开启全新任务前优先使用）。",
	"",
	"防遗忘铁律：",
	"1. 不要只在首个 prompt 维护 todos，后续每轮推进都要实时更新状态（开工前标 in_progress，完成后立即标 completed）。",
	"2. 中途 prompt 调整任务方向时，立即同步 delete/update 旧项并 create 新项，绝不沿用过时清单。",
	"3. 首个任务全部完成后，新 prompt 提出新需求时必须先 clear 再 create 新清单。",
].join("\n");

// ── 纯状态机 ──────────────────────────────────────────────────

export function emptyState() {
	return { tasks: [], nextId: 1 };
}

function cloneTasks(tasks) {
	return tasks.map((task) => ({
		...task,
		...(task.blockedBy ? { blockedBy: [...task.blockedBy] } : {}),
	}));
}

function isValidState(value) {
	return (
		value !== null &&
		typeof value === "object" &&
		Array.isArray(value.tasks) &&
		typeof value.nextId === "number" &&
		Number.isInteger(value.nextId) &&
		value.nextId >= 1
	);
}

function hasCycle(tasks, targetId, candidateDeps) {
	const adj = new Map();
	for (const task of tasks) {
		if (task.status === "deleted") continue;
		adj.set(task.id, task.id === targetId ? [...candidateDeps] : [...(task.blockedBy ?? [])]);
	}
	const visited = new Set();
	const stack = [...candidateDeps];
	while (stack.length > 0) {
		const cur = stack.pop();
		if (cur === targetId) return true;
		if (visited.has(cur)) continue;
		visited.add(cur);
		for (const next of adj.get(cur) ?? []) stack.push(next);
	}
	return false;
}

export function formatTaskLine(task) {
	const icon =
		task.status === "completed" ? "[✓]" :
		task.status === "in_progress" ? "[◐]" :
		task.status === "deleted" ? "[×]" : "[ ]";
	const suffix = task.status === "in_progress" && task.activeForm ? ` (${task.activeForm})` : "";
	const deps = task.blockedBy?.length ? ` [blockedBy: ${task.blockedBy.map((d) => `#${d}`).join(", ")}]` : "";
	return `${icon} #${task.id}: ${task.subject}${suffix}${deps}`;
}

export function applyDevTodoMutation(prev, params) {
	const tasks = cloneTasks(prev.tasks);
	let nextId = prev.nextId;

	const fail = (message) => ({
		state: prev,
		text: `错误：${message}`,
		changed: false,
		error: message,
	});

	switch (params.action) {
		case "create": {
			const hasBatch = Array.isArray(params.tasks) && params.tasks.length > 0;
			if (hasBatch && params.subject) {
				return fail("create 时不能同时传 subject 和 tasks[]");
			}
			if (!hasBatch && !params.subject?.trim()) {
				return fail("create 需要提供非空 subject 或 tasks[]");
			}

			const specs = hasBatch
				? params.tasks
				: [{
					subject: params.subject,
					description: params.description,
					activeForm: params.activeForm,
					blockedBy: params.blockedBy,
				}];

			const created = [];
			for (const spec of specs) {
				const subject = spec.subject?.trim();
				if (!subject) return fail("任务 subject 不能为空");
				const deps = spec.blockedBy?.length ? [...new Set(spec.blockedBy)] : undefined;
				if (deps) {
					for (const depId of deps) {
						const dep = tasks.find((t) => t.id === depId);
						if (!dep) return fail(`blockedBy 中的 #${depId} 不存在`);
						if (dep.status === "deleted") return fail(`blockedBy 中的 #${depId} 已删除`);
					}
				}
				const item = {
					id: nextId++,
					subject,
					status: "pending",
					...(spec.description?.trim() ? { description: spec.description.trim() } : {}),
					...(spec.activeForm?.trim() ? { activeForm: spec.activeForm.trim() } : {}),
					...(deps ? { blockedBy: deps } : {}),
				};
				tasks.push(item);
				created.push(item);
			}

			const summary = created.length === 1
				? `已创建任务 #${created[0].id}：${created[0].subject}`
				: `已批量创建 ${created.length} 项任务：\n${created.map(formatTaskLine).join("\n")}`;
			return { state: { tasks, nextId }, text: summary, changed: true };
		}

		case "update": {
			if (params.id === undefined) return fail("update 需要提供任务 id");
			const task = tasks.find((t) => t.id === params.id);
			if (!task) return fail(`未找到任务 #${params.id}`);
			if (task.status === "deleted") return fail(`任务 #${params.id} 已删除，无法更新`);

			const hasField =
				params.status !== undefined ||
				params.subject !== undefined ||
				params.description !== undefined ||
				params.activeForm !== undefined ||
				params.addBlockedBy !== undefined ||
				params.removeBlockedBy !== undefined;
			if (!hasField) return fail("update 至少需要提供一个待修改字段（如 status、subject、activeForm 等）");

			let changed = false;
			if (params.subject !== undefined) {
				const next = params.subject.trim();
				if (!next) return fail("subject 不能为空");
				if (next !== task.subject) {
					task.subject = next;
					changed = true;
				}
			}
			if (params.description !== undefined) {
				const next = params.description.trim() || undefined;
				if (next !== task.description) {
					if (next === undefined) delete task.description;
					else task.description = next;
					changed = true;
				}
			}
			if (params.activeForm !== undefined) {
				const next = params.activeForm.trim() || undefined;
				if (next !== task.activeForm) {
					if (next === undefined) delete task.activeForm;
					else task.activeForm = next;
					changed = true;
				}
			}
			if (params.addBlockedBy?.length || params.removeBlockedBy?.length) {
				const depSet = new Set(task.blockedBy ?? []);
				for (const depId of params.addBlockedBy ?? []) {
					if (depId === task.id) return fail(`任务 #${task.id} 不能依赖自身`);
					const dep = tasks.find((t) => t.id === depId);
					if (!dep) return fail(`addBlockedBy 中的 #${depId} 不存在`);
					if (dep.status === "deleted") return fail(`addBlockedBy 中的 #${depId} 已删除`);
					depSet.add(depId);
				}
				for (const depId of params.removeBlockedBy ?? []) depSet.delete(depId);
				const nextDeps = [...depSet];
				if (hasCycle(tasks, task.id, nextDeps)) return fail(`依赖关系存在循环（涉及 #${task.id}）`);
				const prevDeps = task.blockedBy ?? [];
				if (nextDeps.length !== prevDeps.length || nextDeps.some((v, idx) => v !== prevDeps[idx])) {
					if (nextDeps.length > 0) task.blockedBy = nextDeps;
					else delete task.blockedBy;
					changed = true;
				}
			}
			if (params.status !== undefined && params.status !== task.status) {
				task.status = params.status;
				changed = true;
			}

			if (!changed) {
				return { state: prev, text: `任务 #${task.id} 无变化：${formatTaskLine(task)}`, changed: false };
			}
			return { state: { tasks, nextId }, text: `已更新任务 #${task.id}：${formatTaskLine(task)}`, changed: true };
		}

		case "delete": {
			if (params.id === undefined) return fail("delete 需要提供任务 id");
			const task = tasks.find((t) => t.id === params.id);
			if (!task) return fail(`未找到任务 #${params.id}`);
			if (task.status === "deleted") {
				return { state: prev, text: `任务 #${task.id} 已经是 deleted 状态`, changed: false };
			}
			task.status = "deleted";
			return { state: { tasks, nextId }, text: `已删除任务 #${task.id}：${task.subject}`, changed: true };
		}

		case "clear": {
			const count = tasks.filter((t) => t.status !== "deleted").length;
			return { state: emptyState(), text: `已清空任务清单（原 ${count} 项）`, changed: true };
		}

		case "get": {
			if (params.id === undefined) return fail("get 需要提供任务 id");
			const task = tasks.find((t) => t.id === params.id);
			if (!task) return fail(`未找到任务 #${params.id}`);
			const lines = [formatTaskLine(task)];
			if (task.description) lines.push(`说明：${task.description}`);
			return { state: prev, text: lines.join("\n"), changed: false };
		}

		case "list": {
			const visible = tasks.filter((t) => {
				if (!params.includeDeleted && t.status === "deleted") return false;
				if (params.status && t.status !== params.status) return false;
				return true;
			});
			if (visible.length === 0) {
				return { state: prev, text: "当前没有待办任务。", changed: false };
			}
			return { state: prev, text: visible.map(formatTaskLine).join("\n"), changed: false };
		}

		default:
			return fail(`未知操作：${String(params.action)}`);
	}
}

// ── 原生 TodoPanel 同步格式 ───────────────────────────────────

/**
 * 将非删除任务转为 DSH 原生 `todo/write` 所需格式：
 * - 进行中、待办排在前，已完成排在后；
 * - 每条以 `#id ` 开头，确保 content 唯一且前端 `lib/client.js` 可精准对 `#id` 之外的标题加删除线。
 */
export function toNativeTodoItems(state) {
	const visible = state.tasks.filter((t) => t.status !== "deleted");
	const ordered = [
		...visible.filter((t) => t.status === "in_progress"),
		...visible.filter((t) => t.status === "pending"),
		...visible.filter((t) => t.status === "completed"),
	];
	return ordered.map((task) => {
		const activeSuffix = task.status === "in_progress" && task.activeForm ? ` — ${task.activeForm}` : "";
		return {
			content: `#${task.id} ${task.subject}${activeSuffix}`,
			status: task.status,
		};
	});
}

// ── 动态防遗忘提醒生成 ────────────────────────────────────────

export function buildTodoTurnReminder(state) {
	const visible = state.tasks.filter((t) => t.status !== "deleted");
	if (visible.length === 0) {
		return [
			"## 本轮 Todo 状态提醒（dev_todo）",
			"- 当前待办清单为空。若本轮是 3 步以上的开发、排查、重构、测试或优化任务，请先调用 `dev_todo` 创建任务清单并按进度持续更新；单步极简改动或纯问答可跳过。",
		].join("\n");
	}

	const completed = visible.filter((t) => t.status === "completed");
	const active = visible.filter((t) => t.status !== "completed");

	if (active.length === 0) {
		return [
			"## 本轮 Todo 状态提醒（dev_todo）",
			`- 当前清单中的 ${completed.length} 项任务已全部完成。`,
			"- **重要**：若本轮用户 prompt 要求开发新功能、修复新问题或启动新任务，请务必先调用 `dev_todo` 执行 `clear` 清空旧清单，再为新任务 `create` 新的 todos；不要停留在旧已完成清单上不再建单。",
		].join("\n");
	}

	const preview = active.slice(0, 6).map(formatTaskLine).join("\n");
	const more = active.length > 6 ? `\n... 另有 ${active.length - 6} 项未完成` : "";
	return [
		"## 本轮 Todo 状态提醒（dev_todo）",
		`- 当前仍有 ${active.length} 项未完成（已完成 ${completed.length}/${visible.length}）：`,
		preview + more,
		"- **继续原任务**：按进度实时 `update` 状态（开工前标 `in_progress`，完成后立即标 `completed`），不要只在首个 prompt 更新。",
		"- **中途改向/改需求**：若本轮用户 prompt 调整了任务方向、范围或方案，必须立即用 `delete`/`update`/`create` 同步改写清单，严禁继续沿用过时旧项走过场。",
		"- **开启全新任务**：若本轮切换为完全独立的新需求，请先 `clear` 再为新任务 `create` 新清单。",
	].join("\n");
}

// ── 会话状态读写与持久化 ──────────────────────────────────────

/** 从会话事件日志回放最新的 dev_todo 状态；兼容无 snapshotEvents 的轻量桩对象。 */
export function replayDevTodoFromSession(session) {
	let state = emptyState();
	if (!session || typeof session.snapshotEvents !== "function") return state;
	for (const event of session.snapshotEvents()) {
		const record = pluginRecordOf(event);
		if (record !== undefined && record.type === DEV_TODO_RECORD_TYPE && isValidState(record.data)) {
			state = { tasks: cloneTasks(record.data.tasks), nextId: record.data.nextId };
		}
	}
	return state;
}

function persistDevTodoState(session, state) {
	let persisted = false;
	if (typeof session.append === "function") {
		try {
			appendPluginRecord(session, DEV_TODO_RECORD_TYPE, {
				tasks: cloneTasks(state.tasks),
				nextId: state.nextId,
			});
			persisted = true;
		} catch {
			// 非真实 Session Store 实例（例如单测 stub）时回退到内存态
		}
	}
	syncNativeTodoPanel(session, state);
	return persisted;
}

export function syncNativeTodoPanel(session, state) {
	if (!session || typeof session.append !== "function") return;
	const items = toNativeTodoItems(state);
	try {
		session.append("todo/write", { todos: items });
	} catch {
		// 宿主拒绝或会话尚未进入时静默跳过，避免破坏主流程
	}
}

export function formatTodoListOverview(state) {
	const visible = state.tasks.filter((t) => t.status !== "deleted");
	if (visible.length === 0) return "当前没有待办任务。";
	const inProgress = visible.filter((t) => t.status === "in_progress");
	const pending = visible.filter((t) => t.status === "pending");
	const completed = visible.filter((t) => t.status === "completed");

	const lines = [
		`Dev Todos：已完成 ${completed.length}/${visible.length} · 进行中 ${inProgress.length} · 待办 ${pending.length}`,
	];
	if (inProgress.length > 0) lines.push("── 进行中 ──", ...inProgress.map(formatTaskLine));
	if (pending.length > 0) lines.push("── 待办 ──", ...pending.map(formatTaskLine));
	if (completed.length > 0) lines.push("── 已完成 ──", ...completed.map(formatTaskLine));
	return lines.join("\n");
}

/**
 * 创建会话级 dev_todo 状态管理器：
 * - 内存按 Session 实例缓存当前状态；
 * - 首次访问时自动从 Session 日志回放恢复；
 * - 监听 `session/disposed` 释放内存；
 * - 每次变更同时持久化到 Session 插件记录并同步原生 `todo/write`。
 */
export function createDevTodoStore(ctx) {
	const states = new Map();

	ctx.on?.("session/disposed", (session) => {
		states.delete(session);
	}, { global: true });

	ctx.effect?.(() => () => {
		states.clear();
	});

	function getState(session) {
		if (!session) return emptyState();
		if (states.has(session)) return states.get(session);
		const restored = replayDevTodoFromSession(session);
		states.set(session, restored);
		return restored;
	}

	function setState(session, nextState) {
		if (!session) return;
		states.set(session, nextState);
		persistDevTodoState(session, nextState);
	}

	/** 新一轮 turn 开始时，若有未清空的任务清单，重新同步原生 TodoPanel（因原生投影在 turn/start 会归零）。 */
	function resyncPanelIfNonEmpty(session) {
		if (!session) return;
		const current = getState(session);
		if (current.tasks.some((t) => t.status !== "deleted")) {
			syncNativeTodoPanel(session, current);
		}
	}

	return { getState, setState, resyncPanelIfNonEmpty };
}

// ── 工具定义与命令注册 ────────────────────────────────────────

const createTaskItemSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		subject: { type: "string", required: true, description: "简短祈使句任务标题（如「实现多选交互」）" },
		description: { type: "string", description: "可选的详细任务说明" },
		activeForm: { type: "string", description: "进行中时的动态提示文案（如「正在实现多选交互」）" },
		blockedBy: { type: "array", items: { type: "integer" }, description: "前置依赖的任务 ID 列表" },
	},
};

const taskOutputSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		id: { type: "integer", required: true },
		subject: { type: "string", required: true },
		status: { type: "string", required: true, enum: [...STATUSES] },
		description: { type: "string" },
		activeForm: { type: "string" },
		blockedBy: { type: "array", items: { type: "integer" } },
	},
};

export function createDevTodoTool(store) {
	return defineTool({
		name: DEV_TODO_TOOL_NAME,
		host: "independent",
		description: DEV_TODO_DESCRIPTION,
		parameters: {
			action: {
				type: "string",
				required: true,
				enum: [...ACTIONS],
				description: "操作类型：create（单条或 tasks[] 批量创建）、update（更新状态/字段/依赖）、list、get、delete（墓碑删除）、clear（清空重置）",
			},
			subject: { type: "string", description: "单条 create 时的任务标题，或 update 时的新标题" },
			description: { type: "string", description: "任务详细说明" },
			activeForm: { type: "string", description: "in_progress 状态的进行中文案" },
			status: {
				type: "string",
				enum: [...STATUSES],
				description: "update 时的目标状态（pending → in_progress → completed，或 deleted），或 list 时的状态过滤",
			},
			id: { type: "integer", description: "update / get / delete 时的任务 ID" },
			blockedBy: { type: "array", items: { type: "integer" }, description: "create 时的初始依赖 ID 列表" },
			addBlockedBy: { type: "array", items: { type: "integer" }, description: "update 时追加的依赖 ID 列表" },
			removeBlockedBy: { type: "array", items: { type: "integer" }, description: "update 时移除的依赖 ID 列表" },
			includeDeleted: { type: "boolean", description: "list 时是否包含已删除（deleted）任务，默认 false" },
			tasks: {
				type: "array",
				items: createTaskItemSchema,
				description: "批量创建多个互不依赖的任务；与 subject 二选一",
			},
		},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					action: { type: "string", required: true, enum: [...ACTIONS] },
					text: { type: "string", required: true },
					tasks: { type: "array", required: true, items: taskOutputSchema },
					nextId: { type: "integer", required: true },
					error: { type: "string" },
				},
			},
			render: (_args, value) => [{ type: "text", text: value.text }],
		},
		async execute(args, exec) {
			const session = exec?.agent?.session;
			if (!session) {
				throw new ToolContextUnavailableError("dev_todo requires an owning agent session");
			}
			const prev = store.getState(session);
			const outcome = applyDevTodoMutation(prev, args);
			if (outcome.changed) {
				store.setState(session, outcome.state);
			}
			return {
				action: args.action,
				text: outcome.text,
				tasks: cloneTasks(outcome.state.tasks),
				nextId: outcome.state.nextId,
				...(outcome.error ? { error: outcome.error } : {}),
			};
		},
	});
}

export function registerDevTodosCommand(ctx, store) {
	return ctx.commands.register({
		name: DEV_TODO_COMMAND_NAME,
		description: "查看当前会话的全部 dev_todo 任务清单",
		handler(invocation) {
			const state = store.getState(invocation.agent?.session);
			return { kind: "success", text: formatTodoListOverview(state) };
		},
	});
}
