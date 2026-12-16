import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { buildStep, remainingPhases } from "../plan";
import { repoRoot } from "../worktrees";

const plan = `# Agent runner plan

Intro.

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Slot-aware stack | – | done | \`feat(web, backend): let the web port come from env\` |
| 2 | Slot scripts | 1 | done | \`feat(tooling, backend): add slot:up and slot:down\` |
| 3 | Runner core: GitHub and decisions | 2 | todo | |
| 4 | Review, docs and cleanup | 3 | todo | |

## Decisions

| 9 | Not a phase | – | todo | |
`;

describe("remainingPhases", () => {
	test("reads the Status table's todo rows", () => {
		expect(remainingPhases(plan)).toEqual([
			{ number: 3, title: "Runner core: GitHub and decisions", status: "todo" },
			{ number: 4, title: "Review, docs and cleanup", status: "todo" },
		]);
	});

	test("reads the plan template", async () => {
		const template = await readFile(
			join(
				repoRoot,
				".agents/skills/implementation-plan/assets/plan-template.md",
			),
			"utf8",
		);
		expect(remainingPhases(template).map((phase) => phase.number)).toEqual([1]);
	});

	test("is empty when every phase is done", () => {
		expect(remainingPhases(plan.replaceAll("| todo |", "| done |"))).toEqual(
			[],
		);
	});

	test("throws without a Status table", () => {
		expect(() => remainingPhases("# Plan\n\n## Decisions\n")).toThrow();
		expect(() =>
			remainingPhases("# Plan\n\n## Status\n\nNone yet.\n"),
		).toThrow();
	});
});

describe("buildStep", () => {
	test("plans when there is no plan file", () => {
		expect(buildStep(undefined)).toBe("plan");
	});

	test("builds while phases are left", () => {
		expect(buildStep(plan)).toBe("phase");
	});

	test("ships when none are left", () => {
		expect(buildStep(plan.replaceAll("| todo |", "| done |"))).toBe("ship");
	});

	test("leaves an unreadable plan to the phase skill", () => {
		expect(buildStep("# Plan\n")).toBe("phase");
	});
});
