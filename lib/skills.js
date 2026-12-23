import { fileURLToPath } from "node:url";
import * as filesystemSkills from "@deepseek-ai/dsh-skill-filesystem";
import { isModelInvocable, renderSkillContent } from "@deepseek-ai/dsh-skill";
import { projectCwd } from "./session-utils.js";

export function registerBundledSkills(ctx) {
	return ctx.plugin(filesystemSkills, {
		providerName: "dev-workflow",
		includeDefaultRoots: false,
		bundledSkillDir: fileURLToPath(new URL("../skills/", import.meta.url)),
	});
}

async function loadSkill(ctx, agent, name, signal, fallback) {
	signal?.throwIfAborted();
	const cwd = projectCwd(ctx, agent);
	try {
		const skills = ctx.get("skills");
		const skill = await skills?.get(name, {
			cwd,
			scope: agent,
			signal,
		});
		signal?.throwIfAborted();
		if (!skill) return { warning: `未找到 ${name} 技能，${fallback}。` };
		if (!isModelInvocable(skill)) {
			return { warning: `${name} 技能禁止模型调用，${fallback}。` };
		}
		if (!skill.content.trim()) return { warning: `${name} 技能正文为空，${fallback}。` };
		return { instruction: renderSkillContent(skill) };
	} catch (error) {
		signal?.throwIfAborted();
		return { warning: `读取 ${name} 技能失败：${error.message}；${fallback}。` };
	}
}

export function loadPromptCheck(ctx, agent, signal) {
	return loadSkill(ctx, agent, "prompt-check", signal, "使用内置需求确认流程");
}

export function loadDecisionCouncil(ctx, agent, signal) {
	return loadSkill(ctx, agent, "sol-decision-council", signal, "继续当前流程");
}

export function loadTaskReport(ctx, agent, signal) {
	return loadSkill(ctx, agent, "task-report-generator", signal, "按全局规则第 7 节输出报告");
}

export function loadDeepOptimize(ctx, agent, signal) {
	return loadSkill(ctx, agent, "deep-optimize", signal, "按已确认的优化边界直接执行性能与精简优化");
}
