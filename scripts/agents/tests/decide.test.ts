import { describe, expect, test } from "bun:test";
import {
	agentComment,
	agentMarker,
	buildSlots,
	decide,
	type Lease,
	label,
	labelChange,
	questionsSlots,
	replaceScreenshots,
	type Ticket,
	transition,
	withCloses,
} from "../decide";
import type { StepResult } from "../result";

const ticket = (
	number: number,
	labels: string[] = [],
	extra: Partial<Ticket> = {},
): Ticket => ({
	number,
	title: `Ticket ${number}`,
	state: "open",
	labels,
	openBlockers: [],
	...extra,
});

const planWith = (status: "todo" | "done") => `# Plan

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | First | – | ${status} | |
`;

const run = (tickets: Ticket[], leases: Lease[] = [], paused = false) => {
	const result = decide({ tickets, leases, paused });
	return {
		...result,
		of: (issue: number) =>
			result.tickets.find((entry) => entry.issue === issue)?.decision,
	};
};

const starts = (tickets: Ticket[], leases: Lease[] = []) =>
	run(tickets, leases).tickets.flatMap(({ issue, decision }) =>
		decision.kind === "start" ? [{ issue, ...decision }] : [],
	);

describe("blockers", () => {
	test("a blocked ticket's questions still run", () => {
		expect(run([ticket(1, [], { openBlockers: [9] })]).of(1)).toEqual({
			kind: "start",
			slot: 3,
			step: "questions",
			resumed: false,
		});
	});

	test("an answered blocked ticket is never built", () => {
		const blocked = ticket(1, [label.answered], { openBlockers: [9, 10] });
		expect(run([blocked]).of(1)).toEqual({
			kind: "wait",
			reason: "blocked by #9, #10",
		});
	});

	test("a resumed blocked ticket is not built either", () => {
		const blocked = ticket(1, [label.building], { openBlockers: [9] });
		expect(run([blocked]).of(1)?.kind).toBe("wait");
	});

	test("an idle lease on a blocked ticket is released", () => {
		const blocked = ticket(1, [label.building], { openBlockers: [9] });
		expect(run([blocked], [{ slot: 1, issue: 1, busy: false }]).of(1)).toEqual({
			kind: "release",
			slot: 1,
			reason: "blocked by #9",
		});
	});

	test("the ticket builds once its blockers close", () => {
		expect(run([ticket(1, [label.answered])]).of(1)).toMatchObject({
			kind: "start",
			step: "plan",
		});
	});
});

describe("agent:skip", () => {
	test.each([
		[[label.skip]],
		[[label.skip, label.answered]],
		[[label.skip, label.building]],
		[[label.skip, label.asking]],
	])("a ticket labelled %p is never touched", (labels) => {
		const result = run([ticket(1, labels)]);
		expect(result.of(1)).toEqual({ kind: "ignore", reason: label.skip });
		expect(result.exit).toBe(true);
	});

	test("an idle lease is released when the user adds agent:skip", () => {
		expect(
			run(
				[ticket(1, [label.building, label.skip])],
				[{ slot: 2, issue: 1, busy: false }],
			).of(1),
		).toEqual({ kind: "release", slot: 2, reason: label.skip });
	});
});

describe("slot limits", () => {
	const many = [
		...[1, 2, 3, 4, 5].map((n) => ticket(n, [label.answered])),
		...[6, 7, 8].map((n) => ticket(n)),
		...[9, 10].map((n) => ticket(n, [label.building])),
		ticket(11, [label.asking]),
	];

	const leaseSets: Lease[][] = [
		[],
		[{ slot: 1, issue: 1, busy: true }],
		[{ slot: 2, issue: 9, busy: false }],
		[{ slot: 3, issue: 6, busy: true }],
		[
			{ slot: 1, issue: 1, busy: true },
			{ slot: 2, issue: 2, busy: true },
			{ slot: 3, issue: 6, busy: true },
		],
	];

	test.each(leaseSets)("never more than the slots allow (%#)", (...leases) => {
		const started = starts(many, leases);
		const continuing = new Set(started.map((s) => s.issue));
		const slots = [
			...leases.filter((l) => !continuing.has(l.issue)).map((l) => l.slot),
			...started.map((s) => s.slot),
		];
		expect(new Set(slots).size).toBe(slots.length);

		const build = slots.filter((slot) => buildSlots.includes(slot));
		const questions = slots.filter((slot) => questionsSlots.includes(slot));
		expect(build.length).toBeLessThanOrEqual(buildSlots.length);
		expect(questions.length).toBeLessThanOrEqual(questionsSlots.length);

		for (const start of started) {
			const allowed = start.step === "questions" ? questionsSlots : buildSlots;
			expect(allowed).toContain(start.slot);
		}
	});

	test("fills every free slot", () => {
		expect(starts(many).map((s) => s.slot)).toEqual([1, 2, 3]);
	});

	test("the rest wait", () => {
		const result = run(many);
		expect(result.of(5)).toEqual({
			kind: "wait",
			reason: "waiting for a build slot",
		});
		expect(result.of(7)).toEqual({
			kind: "wait",
			reason: "waiting for the questions slot",
		});
	});

	test("a busy ticket keeps its slot and isn't started again", () => {
		const result = run(
			[ticket(1, [label.building])],
			[{ slot: 2, issue: 1, busy: true }],
		);
		expect(result.of(1)).toEqual({ kind: "running", slot: 2 });
		expect(result.exit).toBe(false);
	});

	test("an idle lease continues in its own slot with the next build step", () => {
		const result = run(
			[
				ticket(1, [label.planning], { plan: planWith("todo") }),
				ticket(2, [label.answered]),
			],
			[{ slot: 2, issue: 1, busy: false }],
		);
		expect(result.of(1)).toEqual({
			kind: "start",
			slot: 2,
			step: "phase",
			resumed: false,
		});
		expect(result.of(2)).toMatchObject({ kind: "start", slot: 1 });
	});

	test("a paused runner starts nothing", () => {
		const result = run(many, [{ slot: 2, issue: 9, busy: false }], true);
		expect(
			result.tickets.filter(({ decision }) => decision.kind === "start"),
		).toEqual([]);
		expect(result.of(1)).toEqual({ kind: "wait", reason: "paused" });
		expect(result.of(9)).toEqual({ kind: "wait", reason: "paused" });
	});
});

describe("priority and restart", () => {
	test("running labels resume ahead of answered tickets", () => {
		const tickets = [
			ticket(1, [label.answered]),
			ticket(2, [label.answered]),
			ticket(3, [label.shipping], { plan: planWith("done") }),
			ticket(4, [label.planning]),
		];
		expect(starts(tickets)).toEqual([
			{ issue: 3, kind: "start", slot: 1, step: "ship", resumed: true },
			{ issue: 4, kind: "start", slot: 2, step: "plan", resumed: true },
		]);
	});

	test("an asking ticket resumes ahead of new questions", () => {
		expect(starts([ticket(1), ticket(2, [label.asking])])).toEqual([
			{ issue: 2, kind: "start", slot: 3, step: "questions", resumed: true },
		]);
	});

	test("answered tickets go in the parent's order", () => {
		const tickets = [5, 3, 8].map((n) => ticket(n, [label.answered]));
		expect(starts(tickets).map((s) => s.issue)).toEqual([5, 3]);
	});

	test("the build step comes from the worktree's plan", () => {
		const tickets = [
			ticket(1, [label.building]),
			ticket(2, [label.building], { plan: planWith("todo") }),
			ticket(3, [label.building], { plan: planWith("done") }),
		];
		const result = run(tickets, [{ slot: 3, issue: 99, busy: true }]);
		expect(result.of(1)).toMatchObject({ step: "plan" });
		expect(result.of(2)).toMatchObject({ step: "phase" });
		expect(
			decide({ tickets: [tickets[2] as Ticket], leases: [], paused: false })
				.tickets[0]?.decision,
		).toMatchObject({ step: "ship" });
	});
});

describe("states", () => {
	test("finished and waiting tickets", () => {
		const result = run([
			ticket(1, [], { state: "closed" }),
			ticket(2, [label.prOpen]),
			ticket(3, [label.failed, label.answered]),
			ticket(4, [label.needsHuman]),
		]);
		expect(result.of(1)).toEqual({ kind: "ignore", reason: "closed" });
		expect(result.of(2)).toEqual({ kind: "finished", reason: label.prOpen });
		expect(result.of(3)).toEqual({ kind: "finished", reason: label.failed });
		expect(result.of(4)).toEqual({
			kind: "wait",
			reason: "waiting for the owner's answer",
		});
	});

	test("agent:answered wins over a needs-human label left in place", () => {
		expect(
			run([ticket(1, [label.needsHuman, label.answered])]).of(1),
		).toMatchObject({
			kind: "start",
			step: "plan",
		});
	});

	test("exits only when every ticket is skipped, pr-open or failed and no slot is held", () => {
		const done = [
			ticket(1, [], { state: "closed" }),
			ticket(2, [label.prOpen]),
			ticket(3, [label.failed]),
			ticket(4, [label.skip]),
		];
		expect(run(done).exit).toBe(true);
		expect(run([...done, ticket(5, [label.needsHuman])]).exit).toBe(false);
		expect(
			run([...done, ticket(5, [label.answered], { openBlockers: [1] })]).exit,
		).toBe(false);
		expect(run(done, [{ slot: 1, issue: 2, busy: true }]).exit).toBe(false);
	});

	test("a lease on an issue that left the parent is released when idle", () => {
		const result = run(
			[],
			[
				{ slot: 1, issue: 7, busy: false },
				{ slot: 2, issue: 8, busy: true },
			],
		);
		expect(result.of(7)).toMatchObject({ kind: "release", slot: 1 });
		expect(result.of(8)).toEqual({ kind: "running", slot: 2 });
	});

	test("a ticket closed while its session runs is stopped, and its slot is freed once the session ends", () => {
		const closed = ticket(1, [label.building], { state: "closed" });
		const running = run([closed], [{ slot: 1, issue: 1, busy: true }]);
		expect(running.of(1)).toEqual({ kind: "stop", slot: 1, reason: "closed" });
		expect(running.exit).toBe(false);
		expect(run([closed], [{ slot: 1, issue: 1, busy: false }]).of(1)).toEqual({
			kind: "release",
			slot: 1,
			reason: "closed",
		});
	});

	test("a reopened issue with agent:pr-open stays finished", () => {
		expect(run([ticket(1, [label.prOpen])]).of(1)).toEqual({
			kind: "finished",
			reason: label.prOpen,
		});
	});
});

describe("labelChange", () => {
	test("swaps runner labels and keeps the rest", () => {
		expect(
			labelChange([label.answered, "Bug", label.skip], label.planning),
		).toEqual({ add: [label.planning], remove: [label.answered] });
	});

	test("adds nothing when the label is already there", () => {
		expect(labelChange([label.building], label.building)).toEqual({
			add: [],
			remove: [],
		});
	});
});

const result = (fields: Partial<StepResult>): StepResult => ({
	status: "done",
	summary: "Did it.",
	...fields,
});

describe("transition", () => {
	const base = { issue: 7, logPath: ".agent-runs/7/x-plan.jsonl" };

	test("questions with nothing to ask sets agent:answered with a one-line comment", () => {
		const t = transition({ ...base, step: "questions", result: result({}) });
		expect(t).toMatchObject({
			outcome: "answered",
			label: label.answered,
			slot: "free",
		});
		expect(t.comment?.body).toContain("Nothing to decide: Did it.");
		expect(t.comment?.body.startsWith("*From the agent runner")).toBe(true);
		expect(t.comment?.body).toContain(agentMarker);
	});

	test.each([
		"questions",
		"plan",
		"phase",
		"ship",
	] as const)("needs_human on %s posts the comment and frees the slot", (step) => {
		const t = transition({
			...base,
			step,
			result: result({
				status: "needs_human",
				comment: "Which? ![a](screenshot:a.png)",
				screenshots: [".agent-screenshots/a.png"],
			}),
		});
		expect(t).toMatchObject({
			outcome: "needs-human",
			label: label.needsHuman,
			slot: "free",
			comment: { screenshots: [".agent-screenshots/a.png"] },
		});
		expect(t.comment?.body).toContain("Which? ![a](screenshot:a.png)");
	});

	test.each([
		"questions",
		"plan",
		"phase",
		"ship",
	] as const)("failed on %s sets agent:failed and names the log", (step) => {
		const t = transition({
			...base,
			step,
			result: result({ status: "failed", summary: "Broke." }),
		});
		expect(t).toMatchObject({
			outcome: "failed",
			label: label.failed,
			slot: "free",
		});
		expect(t.comment?.body).toContain("Broke.");
		expect(t.comment?.body).toContain(base.logPath);
	});

	test("a plan step keeps the slot when the plan file exists", () => {
		const t = transition({
			...base,
			step: "plan",
			result: result({}),
			planAfter: planWith("todo"),
		});
		expect(t).toMatchObject({ outcome: "next", slot: "keep" });
		expect(t.label).toBeUndefined();
	});

	test("a plan step without a plan file fails", () => {
		expect(
			transition({ ...base, step: "plan", result: result({}) }).outcome,
		).toBe("failed");
	});

	test("a plan step whose plan can't be worked through fails", () => {
		for (const planAfter of [
			"# Plan\n\n## Status table\n| Step | Status |\n|---|---|\n| Fix 1 | todo |\n",
			planWith("done"),
		]) {
			const t = transition({
				...base,
				step: "plan",
				result: result({}),
				planAfter,
			});
			expect(t).toMatchObject({ outcome: "failed", label: label.failed });
		}
	});

	test("a phase step must mark a phase done", () => {
		const progressed = transition({
			...base,
			step: "phase",
			result: result({}),
			planBefore: planWith("todo"),
			planAfter: planWith("done"),
		});
		expect(progressed).toMatchObject({ outcome: "next", slot: "keep" });

		const stuck = transition({
			...base,
			step: "phase",
			result: result({}),
			planBefore: planWith("todo"),
			planAfter: planWith("todo"),
		});
		expect(stuck.outcome).toBe("failed");
	});

	test("a finished ship opens a PR that closes the issue", () => {
		const t = transition({
			...base,
			step: "ship",
			result: result({ prTitle: "feat(web): x", prBody: "Adds x." }),
		});
		expect(t).toMatchObject({
			outcome: "pr-open",
			label: label.prOpen,
			slot: "free",
			pr: { title: "feat(web): x", body: "Adds x.\n\nCloses #7" },
		});
	});
});

describe("comments", () => {
	test("agentComment starts with a visible line and carries the marker", () => {
		const [first, second] = agentComment("plan", "Body").split("\n");
		expect(first).toBe("*From the agent runner (plan step).*");
		expect(second).toBe(agentMarker);
	});

	test("replaceScreenshots swaps each placeholder for its URL", () => {
		expect(
			replaceScreenshots(
				"![One](screenshot:a.png) and ![Two](screenshot:b.png) ![Missing](screenshot:c.png)",
				{ "a.png": "https://x/a.png", "b.png": "https://x/b.png" },
			),
		).toBe(
			"![One](https://x/a.png) and ![Two](https://x/b.png) ![Missing](screenshot:c.png)",
		);
	});

	test("withCloses adds Closes #N only when missing", () => {
		expect(withCloses("Adds x.\n\nCloses #7", 7)).toBe("Adds x.\n\nCloses #7");
		expect(withCloses("Adds x. Closes #70", 7)).toBe(
			"Adds x. Closes #70\n\nCloses #7",
		);
	});
});
