/**
 * /perf-deep-optimize：从 pi-dev-workflow 的 extensions/perf-deep-optimize.ts 移植。
 *
 * 流程：
 *   1. 取命令参数作为优化范围/目标；不带参数时不弹目标输入框，直接以当前项目整体为目标
 *   2. 触发命令后本地直接通过 DSH 提问卡片（零模型 Token）一次性收集：
 *      - 「优化取向」（性能与内存平衡 / 速度优先 / 内存优先）
 *      - 「改动深度」（仅优化内部实现 / 可改 Public API / 允许彻底重构）
 *      并将选中项的标签与详情说明一并拼入提示词（自定义输入保留原文）
 *   3. 阶段 1（只读源码探查 + 特殊业务约束 0~N 题确认 + 开工确认，默认优先使用自带 dev_ask）：
 *      代理确认后单独输出 [PERF-OPT:APPROVED] 或 [PERF-OPT:CANCELLED] 停止
 *   4. 确认开工 → 通过原生技能服务读取最新 deep-optimize 与 task-report-generator，
 *      投递阶段 2 执行提示词（用户确认的边界优先级高于技能默认红线）
 */

import { createUserMessage } from "@deepseek-ai/dsh-llm";
import { NoAnswererError, readAnswer, tryAsk } from "./ask.js";
import {
	checkConfirmation,
	PreCheckAbortedError,
	PreCheckChangedError,
	waitForRestatement,
} from "./pre-check.js";
import { DEV_ASK_TOOL_NAME, TODO_DISCIPLINE_LINES } from "./prompts.js";
import { loadDeepOptimize, loadTaskReport } from "./skills.js";
import { projectCwd } from "./session-utils.js";

export const PERF_COMMAND = {
	command: "perf-deep-optimize",
	description: "(perf) 深度性能优化与代码精简 — 先本地通过提问卡确认优化取向与改动深度，再只读探查特殊业务约束并按实测基线执行",
};

export const PERF_MARKER_APPROVED = "[PERF-OPT:APPROVED]";
export const PERF_MARKER_CANCELLED = "[PERF-OPT:CANCELLED]";
const PERF_MARKERS = [PERF_MARKER_APPROVED, PERF_MARKER_CANCELLED];

const STRATEGY_ID = "perf-strategy";
const DEPTH_ID = "perf-depth";
const RETRY_ID = "perf-retry";

export const PERF_PRE_QUESTIONS = [
	{
		id: STRATEGY_ID,
		header: "优化取向",
		question: "本次优化在性能与内存之间如何取舍？",
		options: [
			{
				label: "性能与内存平衡（推荐）",
				description: "兼顾速度提升与内存控制，不明显增加内存占用。",
			},
			{
				label: "速度优先（空间换时间）",
				description: "全力压榨性能，允许增加可控内存占用换取更高速度。",
			},
			{
				label: "内存优先（省空间为主）",
				description: "优先大幅降低内存与分配开销，同时保证性能不明显退化。",
			},
		],
	},
	{
		id: DEPTH_ID,
		header: "改动深度",
		question: "本次优化允许改到什么程度？",
		options: [
			{
				label: "仅优化内部实现（推荐）",
				description: "严格保持 Public API 与输入/输出数据格式兼容，只优化内部算法与结构。",
			},
			{
				label: "可改 Public API",
				description: "允许修改 Public API 签名，但必须保持输入/输出数据格式兼容。",
			},
			{
				label: "允许彻底重构",
				description: "只要最终功能目标不变，允许大刀阔斧重构架构、模块边界乃至接口。",
			},
		],
	},
];

const RECOMMENDED_SUFFIX_RE = /\s*(?:\((?:recommended|推荐)\)|（(?:recommended|推荐)）)\s*$/iu;

function normalizeOptionLabel(label) {
	return label.trim().replace(RECOMMENDED_SUFFIX_RE, "");
}

function formatPreference(question, answer) {
	const normalized = normalizeOptionLabel(answer);
	const matched = question.options.find(
		(opt) => opt.label === answer || normalizeOptionLabel(opt.label) === normalized,
	);
	return matched ? `${matched.label} — ${matched.description}` : answer;
}

export function buildPerfPrepPrompt(target, prefs) {
	const scope = target.trim() || "当前项目整体（未指定具体模块，请先浏览项目结构确定核心范围）";
	return [
		"[perf-deep-optimize] 深度性能优化准备：只读探查源码并确认特殊约束，不修改代码",
		"",
		"## 优化范围 / 目标",
		scope,
		"",
		"## 用户已确认的前置决策（直接采纳，不要重复提问）",
		`- **优化取向**：${prefs.strategy}`,
		`- **改动深度**：${prefs.depth}`,
		"",
		"## 准备阶段严格流程（按顺序执行，严禁跳过或直接改代码）",
		"",
		"### 第 1 步：只读通读源码并识别特殊业务约束",
		"使用 read / grep / glob 等只读工具通读目标范围内的源码，重点排查**非性能算法类**的特殊业务逻辑或看似低效但可能有业务意图的硬性约束，包括但不限于：",
		"- 刻意的延迟/等待（例如明确写着 `sleep(3)`、退避重试间隔、防抖/节流窗口）",
		"- 顺序、确定性或兼容性硬约束（例如固定排序规则、固定字段顺序、幂等/审计/防重放步骤、刻意单线程串行）",
		"- 安全、合规或可靠性护栏（例如校验和、签名验证、fsync、限流阈值、兜底降级逻辑）",
		"- 其他看似“拖慢性能或显得冗余”，但可能承载特定业务含义的特殊代码位置",
		"",
		"### 第 2 步：按需确认特殊约束边界（0 ~ N 题）",
		"- **若未发现此类特殊业务约束（0 题）**：跳过提问，直接进入第 3 步，并在汇总中写明「未发现需额外确认的特殊业务约束」。",
		`- **若发现了 1 ~ N 处特殊业务约束**：将所有待确认点整理为 \`${DEV_ASK_TOOL_NAME}\` 提问（不可用时允许降级使用外部 \`ask\` 类工具，如有）；每题必须点明**具体文件路径、位置与当前行为**，并提供清晰互斥选项：`,
		"  - **遵守原逻辑（推荐）**：保留该处原有行为与约束，优化方案绕开或在其前提下进行。",
		"  - **允许突破限制**：允许在保证核心业务目标的前提下修改、缩短或移除该限制。",
		"",
		"### 第 3 步：汇总已确认边界并发起开工确认",
		"简要列出：已核实的目标范围与核心文件、已确认的「优化取向」与「改动深度」、第 2 步逐项确认的「特殊约束处理策略」（哪些遵守原逻辑、哪些允许突破）。",
		`然后调用 \`${DEV_ASK_TOOL_NAME}\`（不可用时用外部 \`ask\` 工具）发起最终确认（header：\`确认开工\`），固定提供以下三个选项：`,
		"- **确认开工（推荐）**：按以上边界进入深度性能优化与代码精简。",
		"- **调整边界**：修改上述任一优化取向、改动深度或特殊约束策略后重新确认。",
		"- **取消优化**：暂不修改代码，结束本次流程。",
		"若用户选择「调整边界」，根据用户反馈更新边界并再次发起「确认开工」确认。",
		"",
		"## 本轮硬性约束",
		"- 「优化取向」与「改动深度」已由用户在命令阶段确认，除非用户选择「调整边界」，否则不要重复提问。",
		`- 本轮所有向用户提问默认优先调用本项目自带的 \`${DEV_ASK_TOOL_NAME}\` 工具；仅当 \`${DEV_ASK_TOOL_NAME}\` 不可用时，允许降级使用外部 \`ask\` 类工具（如有）。`,
		"- 本轮严格只读：禁止修改/创建/删除任何文件，禁止运行有副作用的命令，禁止输出重构代码或补丁。",
		`- 用户选择「确认开工」后，不要立即动手改代码，只在回复最后单独输出一行 ${PERF_MARKER_APPROVED} 并立即停止。`,
		`- 用户选择「取消优化」或中途放弃提问时，只在回复最后单独输出一行 ${PERF_MARKER_CANCELLED} 并立即停止。`,
	].join("\n");
}

export function buildPerfExecutionPrompt(target, prefs, confirmedContext, guidance = {}) {
	const scope = target.trim() || "当前项目整体";
	const warnings = [guidance.deepOptimizeWarning, guidance.reportWarning].filter(Boolean);
	return [
		"[perf-deep-optimize] 边界已确认，开始执行深度性能优化",
		"",
		...(warnings.length > 0 ? [...warnings, "请在回复开头向用户说明上述降级原因。", ""] : []),
		"## 优化范围 / 目标",
		scope,
		"",
		"## 前置决策（权威前提）",
		`- **优化取向**：${prefs.strategy}`,
		`- **改动深度**：${prefs.depth}`,
		"",
		"## 已由用户确认的优化边界（权威前提，优先级高于技能默认红线）",
		confirmedContext,
		...(guidance.deepOptimize ? ["", "## deep-optimize 技能指导", guidance.deepOptimize] : []),
		...(guidance.report ? ["", "## task-report-generator 技能指导（最终交付报告格式）", guidance.report] : []),
		"",
		"## 执行与覆盖规则",
		"- 用户已确认的优化边界具有最高优先级，与 `deep-optimize` 技能默认红线冲突时，一律以用户确认的边界为准（若用户在「调整边界」中修改了前置决策，以最终确认汇总为准）。",
		"- 当用户选择「速度优先（空间换时间）」时，放宽技能中关于内存增长的默认限制，但仍须在报告中量化披露内存变化、避免无意义浪费或 OOM 风险。",
		"- 当用户选择「内存优先（省空间为主）」时，将峰值内存、常驻占用与分配次数作为首要优化指标，同时确保耗时/吞吐不出现严重退化。",
		"- 当用户选择「可改 Public API」或「允许彻底重构」时，允许在已授权的深度内调整接口或重构架构，但必须同步更新内部调用方与测试，确保核心功能目标不变。",
		"- 对用户明确要求「遵守原逻辑」的特殊业务代码严禁触碰；仅可对明确授权「允许突破限制」的位置进行优化。",
		`- 执行阶段若需向用户补充提问，同样默认优先使用本项目自带的 \`${DEV_ASK_TOOL_NAME}\` 工具（不可用时允许使用外部 \`ask\` 类工具，如有）。`,
		...TODO_DISCIPLINE_LINES,
		"- 完整遵循 `deep-optimize` 的六阶段工作流（独立分支隔离、测试与基线锁定、轻量探针实测、最多 1~5 个方向、每方向最多 3 轮迭代、失败回退并清理分支）。",
		"- 完成并验证后，严格按 `task-report-generator` 技能指导输出最终交付报告，并将 `deep-optimize` 阶段 6 要求的基线量化对比表、各方向探针与轮次结论、保留改动拆解及内存/配置合规说明完整纳入报告。",
	].join("\n");
}

function stripPerfMarkers(text) {
	return text
		.split("\n")
		.filter((line) => !PERF_MARKERS.includes(line.trim()))
		.join("\n")
		.trim();
}

async function askPrePreferences(ctx, agent, signal, pending) {
	const answer = await tryAsk(ctx, PERF_PRE_QUESTIONS, { agent, signal });
	checkConfirmation(signal, pending);
	if (answer === undefined) return undefined;

	const strategyPicked = readAnswer(answer, STRATEGY_ID);
	const depthPicked = readAnswer(answer, DEPTH_ID);
	const strategyRaw = strategyPicked.custom ?? strategyPicked.label;
	const depthRaw = depthPicked.custom ?? depthPicked.label;
	if (!strategyRaw || !depthRaw) return undefined;

	return {
		strategy: formatPreference(PERF_PRE_QUESTIONS[0], strategyRaw),
		depth: formatPreference(PERF_PRE_QUESTIONS[1], depthRaw),
	};
}

async function runPerfPrepPhase(target, prefs, ctx, agent, signal, notices, attachments, pending) {
	for (;;) {
		pending?.assertCurrent();
		if (pending) {
			pending.resumed = false;
			pending.state.intent = undefined;
			pending.state.changed = false;
			pending.state.cwd = projectCwd(ctx, agent);
		}
		notices.push("正在启动深度优化准备（只读源码探查 + 特殊约束确认）...");
		checkConfirmation(signal, pending);

		const message = createUserMessage({
			content: [{ type: "text", text: buildPerfPrepPrompt(target, prefs) }, ...attachments],
			source: { kind: "user" },
		});
		if (pending) pending.state.messageId = message.id;

		const text = await waitForRestatement(ctx, agent, message, signal, pending);
		if (!text) {
			if (signal?.aborted) throw new PreCheckAbortedError();
			const retry = await tryAsk(
				ctx,
				[
					{
						id: RETRY_ID,
						header: "未获取到确认",
						question: "未获取到深度优化的准备确认结果",
						options: [
							{ label: "重试", description: "重新启动只读源码探查与确认" },
							{ label: "取消", description: "放弃本次深度优化" },
						],
					},
				],
				{ agent, signal },
			);
			checkConfirmation(signal, pending);
			if (retry !== undefined && readAnswer(retry, RETRY_ID).label === "重试") continue;
			return undefined;
		}
		checkConfirmation(signal, pending);

		if (text.includes(PERF_MARKER_APPROVED)) {
			return { status: "approved", context: stripPerfMarkers(text) };
		}
		if (text.includes(PERF_MARKER_CANCELLED)) {
			return { status: "cancelled" };
		}

		const retry = await tryAsk(
			ctx,
			[
				{
					id: RETRY_ID,
					header: "未识别确认结果",
					question: "未识别到深度优化的开工确认结果",
					options: [
						{ label: "重试", description: "重新启动只读源码探查与确认" },
						{ label: "取消", description: "放弃本次深度优化" },
					],
				},
			],
			{ agent, signal },
		);
		checkConfirmation(signal, pending);
		if (retry !== undefined && readAnswer(retry, RETRY_ID).label === "重试") continue;
		return undefined;
	}
}

/**
 * /perf-deep-optimize：本地前置问卷 → 只读探查与边界确认 → 投递执行提示词。
 */
export async function runPerfDeepOptimize(ctx, agent, args, signal, attachments = [], pending) {
	const notices = [];

	try {
		const target = (pending?.state.task ?? args ?? "").trim();
		const prefs = pending?.state.prefs ?? await askPrePreferences(ctx, agent, signal, pending);
		pending?.assertCurrent();
		if (!prefs) {
			notices.push("已取消深度优化，未执行任何改动");
			return { cancelled: true, notices };
		}
		if (pending) pending.state.prefs = prefs;

		const outcome = await runPerfPrepPhase(target, prefs, ctx, agent, signal, notices, attachments, pending);
		checkConfirmation(signal, pending);
		if (!outcome || outcome.status === "cancelled") {
			notices.push("已取消深度优化，未执行任何改动");
			return { cancelled: true, notices };
		}

		let deepOpt;
		let report;
		try {
			deepOpt = await loadDeepOptimize(ctx, agent, signal);
			report = await loadTaskReport(ctx, agent, signal);
		} catch (error) {
			if (signal?.aborted) throw new PreCheckAbortedError();
			throw error;
		}
		if (deepOpt.warning) notices.push(deepOpt.warning);
		if (report.warning) notices.push(report.warning);

		pending?.consume();
		agent.followup(
			createUserMessage({
				content: [
					{
						type: "text",
						text: buildPerfExecutionPrompt(target, prefs, outcome.context, {
							deepOptimize: deepOpt.instruction,
							deepOptimizeWarning: deepOpt.warning,
							report: report.instruction,
							reportWarning: report.warning,
						}),
					},
					...attachments,
				],
				source: { kind: "user" },
			}),
		);
		notices.push("优化边界已确认，开始执行深度性能优化");
		return { cancelled: false, notices };
	} catch (error) {
		if (error instanceof NoAnswererError) return { noUi: true, notices };
		if (error instanceof PreCheckAbortedError) return { aborted: true, notices };
		if (error instanceof PreCheckChangedError) return { changed: true, notices };
		throw error;
	}
}
