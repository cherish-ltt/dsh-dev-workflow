import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Context, Service } from "@deepseek-ai/cordis";
import { AttachmentStore, AttachmentError } from "@deepseek-ai/dsh-attachment";
import CommandRuntime from "@deepseek-ai/dsh-commands";
import { createAssistantMessage } from "@deepseek-ai/dsh-llm";
import SessionProjectionRegistry from "@deepseek-ai/dsh-session-projection";
import { SessionStore } from "@deepseek-ai/dsh-session-store";
import { SystemPrompt } from "@deepseek-ai/dsh-system-prompt";
import ToolRuntime from "@deepseek-ai/dsh-tools";
import { UserQuestionError } from "@deepseek-ai/dsh-user-questions";
import * as workflow from "../lib/index.js";
import { MemorySessionData } from "./memory-session-data.mjs";

const image = {
	type: "image", mediaType: "image/png", name: "screen.png",
	data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
};
const imageBytes = Buffer.from(image.data, "base64");
const fileBytes = Buffer.from("# Requirement\nKeep the attached screenshot.\n");
const file = {
	attachmentId: createHash("sha256").update(fileBytes).digest("hex"),
	name: "requirement.md", bytes: fileBytes.length,
};
const submitted = [{ type: "file", receiptId: "uploaded-file" }, image];
const accept = "是 — 意图正确，开始执行";
const redo = "否 — 意图不正确，我要补充说明后重新分析";
const supplement = "是 + 补充 — 补充说明后直接开工（不重新复述）";
const answer = (label, custom = "") => (request) => ({
	answers: [{ id: request.questions[0].id, selected: label ? [label] : [], custom }],
});

// Native admission policy with in-memory bytes; raster decoding belongs to the host backend.
class MemoryAttachments extends AttachmentStore {
	imageLimits = { maxImagesPerMessage: 1, maxMessageImageBytes: 1024, mediaTypes: ["image/png"] };
	writes = 0;
	images = new Map();
	async validateImage(input) { assert.deepEqual(Buffer.from(input.data), imageBytes); }
	async saveImage(input) {
		this.writes += 1;
		const ref = {
			attachmentId: createHash("sha256").update(input.data).digest("hex"),
			mediaType: input.mediaType, bytes: input.data.length, width: 1, height: 1, name: input.name,
		};
		this.images.set(ref.attachmentId, input.data);
		return ref;
	}
}

class Questions extends Service {
	constructor(ctx) { super(ctx, "userQuestions"); }
	async ask(request) {
		request.agent.asked.push(request.questions);
		const next = request.agent.answers.shift();
		assert.ok(next, `unexpected question: ${request.questions[0].question}`);
		return next(request);
	}
}

const root = new Context();
const agents = [];
let sessionSeq = 0;
try {
	await root.plugin(CommandRuntime);
	await root.plugin(MemorySessionData);
	await root.plugin(SessionStore);
	await root.plugin(SessionProjectionRegistry);
	await root.plugin(SystemPrompt);
	await root.plugin(ToolRuntime);
	const store = root.plugin(MemoryAttachments);
	await store;
	const questions = root.plugin(Questions);
	await questions;
	await root.plugin(workflow);
	const receipts = new WeakMap();
	root.commands.registerFileReceiptResolver((agent, receipt) => receipts.get(agent.session)?.get(receipt));

	async function makeAgent(answers) {
		const data = await root.sessionData.create(`attachments-${++sessionSeq}`, { cwd: "/tmp" });
		const session = root.sessions.prepare(data, { mode: "create" });
		const detach = root.sessions.enter(session);
		root.sessions.announce(session);
		const agent = {
			session, detach,
			status: "idle", sent: [], asked: [], answers: [...answers],
			followup(message) {
				this.sent.push(message);
				if (!message.content[0].text.startsWith("[pre-check]")) return;
				this.status = "running";
				this.session.append("turn/start", { turn: this.sent.length });
				this.session.append("user/message", message, { surfaceOp: "append" });
				setTimeout(() => {
					this.status = "idle";
					this.session.append("assistant/message", {
						turn: this.sent.length, step: 1, stream: [],
						message: createAssistantMessage({ content: [{ type: "text", text: `Report ${this.sent.length}` }], source: { provider: "test", model: "test" } }),
					}, { surfaceOp: "append" });
					this.session.append("turn/end", { turn: this.sent.length, reason: { kind: "completed" } });
				}, 0);
			},
		};
		receipts.set(agent.session, new Map([["uploaded-file", file]]));
		agents.push(agent);
		return agent;
	}
	const run = async (agent, line, attachments = submitted, signal = new AbortController().signal) => {
		let settle;
		const settled = new Promise((resolve) => { settle = resolve; });
		const off = root.on(workflow.WORKFLOW_SETTLED_EVENT, (session, result) => {
			if (session !== agent.session) return;
			off();
			settle(result);
		}, { global: true });
		try {
			const exec = await root.commands.execute(agent, line, attachments, signal);
			if (exec?.result.kind !== "success") {
				off();
				return exec;
			}
			// 验证命令 RPC 本身立即返回（不会阻塞 DSH 输入框），实际结果由后台工作流收敛
			const finalResult = await settled;
			return { ...exec, launchResult: exec.result, result: finalResult };
		} catch (error) {
			off();
			throw error;
		}
	};

	for (const name of ["dev-pre-check", "dev-feat", "dev-fix", "dev-refactor", "dev-test"]) {
		const agent = await makeAgent([answer(redo), answer(undefined, "Only change the layout"), answer(supplement), answer(undefined, "Keep the file content")]);
		const writes = root.attachments.writes;
		const { result } = await run(agent, `/${name} Use the attached materials`);
		assert.equal(result.kind, "success", result.text);
		assert.equal(root.commands.find(agent, name).input.attachments, true);
		assert.equal(agent.sent.length, 3);
		assert.match(agent.sent[1].content[0].text, /Only change the layout/u);
		assert.match(agent.sent[2].content[0].text, /Keep the file content/u);
		const blocks = agent.sent[0].content.slice(1);
		assert.deepEqual(blocks.map((block) => block.type), ["file", "image"]);
		assert.deepEqual(blocks[0].attachment, file);
		assert.deepEqual(Buffer.from(root.attachments.images.get(blocks[1].attachment.attachmentId)), imageBytes);
		for (const message of agent.sent) {
			assert.deepEqual(message.content.slice(1), blocks);
			assert.ok(!message.content[0].text.includes(image.data));
		}
		assert.equal(root.attachments.writes, writes + 1, "analysis, correction and execution reuse stored references");
		console.log(`PASS /${name} native attachments survive correction and supplementary confirmation in order`);
	}

	for (const attachments of [[image], [submitted[0]], []]) {
		const agent = await makeAgent([answer(accept)]);
		const { result } = await run(agent, "/dev-feat Task", attachments);
		assert.equal(result.kind, "success", result.text);
		assert.deepEqual(agent.sent[0].content.slice(1).map((block) => block.type), attachments.map((block) => block.type));
		assert.deepEqual(agent.sent[1].content.slice(1), agent.sent[0].content.slice(1));
	}
	console.log("PASS image-only, file-only and existing text-only inputs");

	const onlyAttachments = await makeAgent([answer(undefined, "Explain the materials"), answer(accept)]);
	assert.equal((await run(onlyAttachments, "/dev-pre-check")).result.kind, "success");
	assert.equal(onlyAttachments.asked[0][0].id, "task");
	assert.match(onlyAttachments.sent[0].content[0].text, /Explain the materials/u);
	assert.deepEqual(onlyAttachments.sent[1].content.slice(1), onlyAttachments.sent[0].content.slice(1));
	console.log("PASS attachment-only invocation asks for the task and retains materials");

	for (const name of ["dev-pre-check", "dev-feat", "dev-fix", "dev-refactor", "dev-test"]) {
		for (const cancelled of [false, true]) {
			const agent = await makeAgent([answer(cancelled ? "取消" : undefined)]);
			await run(agent, `/${name}${cancelled ? " Task" : ""}`);
			assert.equal(agent.sent.length, cancelled ? 1 : 0);
		}
		const aborted = await makeAgent([(request) => { root.emit("dev-workflow/abort", aborted.session); return answer(accept)(request); }]);
		const abortedOut = await run(aborted, `/${name} Task`, submitted);
		assert.equal(abortedOut.result.kind, "error");
		assert.equal(aborted.sent.length, 1);
	}
	console.log("PASS every command preserves task cancellation, confirmation cancellation and abort boundaries");

	for (const [attachments, expected] of [
		[[image, image], /image-count limit/u],
		[[{ ...image, data: "not-base64" }], /canonical base64/u],
		[[{ ...image, mediaType: "image/gif" }], /not accepted/u],
	]) {
		const agent = await makeAgent([]);
		const writes = root.attachments.writes;
		const { result } = await run(agent, "/dev-fix Task", attachments);
		assert.equal(result.kind, "error");
		assert.match(result.text, expected);
		assert.equal(root.attachments.writes, writes);
		assert.equal(agent.sent.length, 0);
	}
	const otherSession = await makeAgent([]);
	receipts.delete(otherSession.session);
	const rejectedFile = await run(otherSession, "/dev-fix Task");
	assert.equal(rejectedFile.result.kind, "error");
	assert.match(rejectedFile.result.text, /receipt is unknown for this session/u);
	assert.equal(otherSession.sent.length, 0);
	console.log("PASS real registry rejects over-limit, invalid images and foreign-session file receipts before workflow entry");

	const writeFailure = root.attachments.saveImage;
	root.attachments.saveImage = async () => { throw new AttachmentError("Cannot store fixture", "ATTACHMENT_WRITE_FAILED"); };
	const failedStorage = await makeAgent([]);
	assert.equal((await run(failedStorage, "/dev-fix Task", [image])).result.kind, "error");
	assert.equal(failedStorage.sent.length, 0);
	root.attachments.saveImage = writeFailure;
	await questions.dispose();
	const noUi = await makeAgent([]);
	const noUiResult = await run(noUi, "/dev-fix Task");
	assert.equal(noUiResult.result.kind, "error");
	assert.match(noUiResult.result.text, /没有交互式界面/u);
	assert.equal(noUi.sent.length, 0, "missing question service fails synchronously before starting agent work");
	await root.plugin(Questions);
	const noProvider = await makeAgent([() => { throw new UserQuestionError("No answerer", "NO_PROVIDER"); }]);
	assert.equal((await run(noProvider, "/dev-fix Task")).result.kind, "error");
	assert.equal(noProvider.sent.length, 1);
	await store.dispose();
	const missingStorage = await makeAgent([]);
	const missing = await run(missingStorage, "/dev-fix Task");
	assert.equal(missing.result.kind, "error");
	assert.match(missing.result.text, /no attachment store/u);
	assert.equal(missingStorage.sent.length, 0);
	console.log("PASS storage errors, missing storage, missing question service and absent answerer fail explicitly without execution");
	console.log("\nALL PASS");
} finally {
	for (const agent of agents) agent.detach();
	await root.fiber.dispose();
}
