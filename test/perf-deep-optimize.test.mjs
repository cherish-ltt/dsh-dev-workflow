import assert from "node:assert/strict";
import { UserQuestionError } from "@deepseek-ai/dsh-user-questions";
import {
	PERF_MARKER_APPROVED,
	PERF_MARKER_CANCELLED,
	runPerfDeepOptimize,
} from "../lib/perf-deep-optimize.js";

let failures = 0;
function check(label, cond, extra = "") {
	if (cond) console.log("PASS", label);
	else {
		failures += 1;
		console.log("FAIL", label, extra);
	}
}

function makeBus() {
	const listeners = new Set();
	return {
		on(fn) {
			listeners.add(fn);
			return () => listeners.delete(fn);
		},
		emit(session, event) {
			for (const fn of listeners) fn(session, event);
		},
	};
}

function makeAgent(bus, reply, cwd = "/tmp") {
	const sent = [];
	const session = { header: { cwd }, meta: {} };
	const agent = {
		sent,
		session,
		status: "idle",
		followup(msg) {
			sent.push(msg.content[0].text);
			agent.status = "running";
			bus.emit(session, { type: "turn/start", data: { turn: sent.length } });
			bus.emit(session, { type: "user/message", data: msg });
			setTimeout(() => {
				agent.status = "idle";
				bus.emit(session, {
					type: "assistant/message",
					seq: sent.length,
					time: Date.now() + 1,
					data: { turn: sent.length, step: 1, message: { content: [{ type: "text", text: reply }] } },
				});
				bus.emit(session, { type: "turn/end", data: { turn: sent.length, reason: { kind: "completed" } } });
			}, 0);
		},
	};
	return agent;
}

function makeCtx(answers, skills) {
	const queue = [...answers];
	const bus = makeBus();
	const ctx = {
		asked: [],
		get(key) {
			if (key === "skills") return skills;
			if (key !== "userQuestions") return undefined;
			return {
				ask: async (request) => {
					const next = queue.shift();
					if (next === undefined) throw new Error("unexpected ask: " + JSON.stringify(request.questions));
					ctx.asked.push(request.questions);
					return next(request);
				},
			};
		},
		on(_evt, fn) {
			return bus.on(fn);
		},
	};
	return { ctx, bus };
}

const pickBoth = (strategy, depth) => () => ({
	answers: [
		{ id: "perf-strategy", selected: [strategy], custom: "" },
		{ id: "perf-depth", selected: [depth], custom: "" },
	],
});

const cancelAsk = () => () => {
	throw new UserQuestionError("cancelled", "ASK_CANCELLED");
};

const fakeSkills = (map) => ({
	async get(name) {
		const content = map[name];
		if (!content) return undefined;
		return {
			name,
			description: name,
			provider: "test",
			source: "runtime",
			content,
			invocation: { modelInvocable: true, userInvocable: true },
		};
	},
});

// ---- 1. 前置问卷取消时不发送任何消息
{
	const { ctx, bus } = makeCtx([cancelAsk()]);
	const agent = makeAgent(bus, `已确认\n${PERF_MARKER_APPROVED}`);
	const out = await runPerfDeepOptimize(ctx, agent, "优化解析器", undefined);
	check("前置问卷取消时零消息发送", out.cancelled === true && agent.sent.length === 0);
	check("前置问卷一次提交两题", ctx.asked.length === 1 && ctx.asked[0].length === 2);
}

// ---- 2. 正常确认开工：前置选项附带详情，确认后才加载 deep-optimize 与 task-report-generator
{
	const loaded = [];
	const skills = {
		async get(name) {
			loaded.push(name);
			return {
				name,
				description: name,
				provider: "test",
				source: "runtime",
				content: name === "deep-optimize" ? "DEEP-OPT-BODY" : "TASK-REPORT-BODY",
				invocation: { modelInvocable: true, userInvocable: true },
			};
		},
	};
	const { ctx, bus } = makeCtx([pickBoth("速度优先（空间换时间）", "可改 Public API")], skills);
	const agent = makeAgent(bus, `已确认特殊约束边界\n${PERF_MARKER_APPROVED}`);
	const out = await runPerfDeepOptimize(ctx, agent, "优化解析器", undefined);
	check("确认开工发送准备与执行两条提示词", out.cancelled === false && agent.sent.length === 2);
	check(
		"阶段 1 含选项详情且不重复提问",
		agent.sent[0].includes("速度优先（空间换时间） — 全力压榨性能，允许增加可控内存占用换取更高速度。")
			&& agent.sent[0].includes("可改 Public API — 允许修改 Public API 签名，但必须保持输入/输出数据格式兼容。")
			&& agent.sent[0].includes("不要重复提问"),
	);
	check("阶段 1 不提前加载 deep-optimize", !agent.sent[0].includes("DEEP-OPT-BODY") && !agent.sent[0].includes("TASK-REPORT-BODY"));
	check(
		"阶段 2 注入两个技能与已确认边界并剥离标记",
		agent.sent[1].includes("DEEP-OPT-BODY")
			&& agent.sent[1].includes("TASK-REPORT-BODY")
			&& agent.sent[1].includes("已确认特殊约束边界")
			&& !agent.sent[1].includes(PERF_MARKER_APPROVED),
	);
	assert.deepEqual(loaded, ["deep-optimize", "task-report-generator"]);
	check("确认后按顺序读取技能", true);
}

// ---- 3. 准备阶段取消：不发送阶段 2、不加载技能；同时验证宿主剥离「（推荐）」后缀时仍附带完整详情
{
	const loaded = [];
	const skills = {
		async get(name) {
			loaded.push(name);
			return undefined;
		},
	};
	const { ctx, bus } = makeCtx([pickBoth("性能与内存平衡", "仅优化内部实现")], skills);
	const agent = makeAgent(bus, `用户取消优化\n${PERF_MARKER_CANCELLED}`);
	const out = await runPerfDeepOptimize(ctx, agent, "优化缓存", undefined);
	check("准备阶段取消不发阶段 2", out.cancelled === true && agent.sent.length === 1);
	check("准备阶段取消不加载执行技能", loaded.length === 0);
	check(
		"宿主剥离「（推荐）」后缀后仍拼入完整选项详情",
		agent.sent[0].includes("性能与内存平衡（推荐） — 兼顾速度提升与内存控制，不明显增加内存占用。")
			&& agent.sent[0].includes("仅优化内部实现（推荐） — 严格保持 Public API 与输入/输出数据格式兼容，只优化内部算法与结构。"),
	);
}

// ---- 4. 无参数时不弹目标输入框，直接针对当前项目整体并支持自定义输入
{
	const customBoth = () => ({
		answers: [
			{ id: "perf-strategy", selected: [], custom: "只要延迟减半" },
			{ id: "perf-depth", selected: ["允许彻底重构"], custom: "" },
		],
	});
	const { ctx, bus } = makeCtx([customBoth], fakeSkills({}));
	const agent = makeAgent(bus, `${PERF_MARKER_CANCELLED}`);
	const out = await runPerfDeepOptimize(ctx, agent, "", undefined);
	check("无参数不弹目标框，只弹 1 次 2 题前置卡", ctx.asked.length === 1 && ctx.asked[0].length === 2);
	check("无参数默认当前项目整体", agent.sent[0].includes("当前项目整体"));
	check(
		"自定义答案原样保留，内置选项带详情",
		agent.sent[0].includes("- **优化取向**：只要延迟减半")
			&& agent.sent[0].includes("允许彻底重构 — 只要最终功能目标不变，允许大刀阔斧重构架构、模块边界乃至接口。"),
	);
	check("取消返回 cancelled", out.cancelled === true);
}

// ---- 5. 无交互界面返回 noUi
{
	const bus = makeBus();
	const agent = makeAgent(bus, PERF_MARKER_APPROVED);
	const out = await runPerfDeepOptimize(
		{ get: () => undefined, on: (_e, fn) => bus.on(fn) },
		agent,
		"",
		undefined,
	);
	check("无交互界面返回 noUi 且零消息", out.noUi === true && agent.sent.length === 0);
}

// ---- 6. 通过真实 CommandRuntime 注册：/perf-deep-optimize 与 /dev-pre-check 立即返回释放输入框，后台继续提问
{
	const { Context, Service } = await import("@deepseek-ai/cordis");
	const { default: CommandRuntime } = await import("@deepseek-ai/dsh-commands");
	const { SessionStore } = await import("@deepseek-ai/dsh-session-store");
	const { default: SessionProjectionRegistry } = await import("@deepseek-ai/dsh-session-projection");
	const { SystemPrompt } = await import("@deepseek-ai/dsh-system-prompt");
	const { default: ToolRuntime } = await import("@deepseek-ai/dsh-tools");
	const workflow = await import("../lib/index.js");
	const { MemorySessionData } = await import("./memory-session-data.mjs");

	const asked = [];
	class BlockingQuestions extends Service {
		constructor(ctx) { super(ctx, "userQuestions"); }
		ask(request) {
			return new Promise((resolve, reject) => {
				asked.push({ request, resolve, reject });
				request.signal?.addEventListener("abort", () => {
					reject(new UserQuestionError("aborted", "ASK_ABORTED"));
				}, { once: true });
			});
		}
	}

	const root = new Context();
	let detach;
	try {
		await root.plugin(CommandRuntime);
		await root.plugin(MemorySessionData);
		await root.plugin(SessionStore);
		await root.plugin(SessionProjectionRegistry);
		await root.plugin(SystemPrompt);
		await root.plugin(ToolRuntime);
		await root.plugin(BlockingQuestions);
		await root.plugin(workflow);

		const data = await root.sessionData.create("non-blocking-composer", { cwd: "/tmp" });
		const session = root.sessions.prepare(data, { mode: "create" });
		detach = root.sessions.enter(session);
		root.sessions.announce(session);
		const agent = { session, status: "idle", followup() {} };

		// 即使提问卡尚未作答，commands.execute 也必须立即 settle（不能阻塞 DSH 输入框）
		for (const line of ["/perf-deep-optimize", "/dev-pre-check"]) {
			const before = asked.length;
			const exec = await Promise.race([
				root.commands.execute(agent, line, [], new AbortController().signal),
				new Promise((_, reject) => setTimeout(() => reject(new Error(`${line} blocked composer`)), 500)),
			]);
			check(`${line} 命令立即返回 success 释放输入框`, exec?.result?.kind === "success");
			await new Promise((r) => setTimeout(r, 20));
			check(`${line} 后台正常弹出提问卡`, asked.length === before + 1);
		}
	} finally {
		detach?.();
		await root.fiber.dispose();
	}
}

console.log(failures === 0 ? "\nALL PASS" : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
