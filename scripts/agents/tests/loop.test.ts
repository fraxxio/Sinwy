import { describe, expect, test } from "bun:test";
import { label, type Ticket } from "../decide";
import { isPaused, pauseEnd, tickPlan } from "../loop";
import { emptyState, type RunnerState, type Session } from "../state";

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

const session = (step: Session["step"], slot: number): Session => ({
	id: "00000000-0000-4000-8000-000000000000",
	step,
	slot,
	log: "/runs/log.jsonl",
	activeMs: 1000,
	started: true,
});

const now = 1_000_000;

const stateWith = (fields: Partial<RunnerState>): RunnerState => ({
	...emptyState(),
	...fields,
});

const starts = (plan: ReturnType<typeof tickPlan>) =>
	plan.decision.tickets.filter(({ decision }) => decision.kind === "start");

describe("tickPlan", () => {
	test("a paused runner starts and resumes no sessions", () => {
		const state = stateWith({
			pausedUntil: now + 1,
			tickets: { 2: { worktree: "/w/2", session: session("phase", 1) } },
			slots: [{ slot: 1, issue: 2 }],
		});
		const plan = tickPlan({
			tickets: [
				ticket(1),
				ticket(2, [label.building]),
				ticket(3, [label.answered]),
			],
			state,
			live: new Set(),
			now,
		});
		expect(plan.paused).toBe(true);
		expect(starts(plan)).toEqual([]);
		expect(plan.resume).toEqual([]);
		expect(plan.decision.exit).toBe(false);
	});

	test("starts again once the pause is over", () => {
		const state = stateWith({ pausedUntil: now });
		expect(isPaused(state, now)).toBe(false);
		const plan = tickPlan({
			tickets: [ticket(1)],
			state,
			live: new Set(),
			now,
		});
		expect(starts(plan).map(({ issue }) => issue)).toEqual([1]);
	});

	test("resumes a stopped session in its own slot instead of starting a new one", () => {
		const state = stateWith({
			tickets: { 2: { worktree: "/w/2", session: session("questions", 3) } },
			slots: [{ slot: 3, issue: 2 }],
		});
		const plan = tickPlan({
			tickets: [ticket(2, [label.asking]), ticket(4)],
			state,
			live: new Set(),
			now,
		});
		expect(plan.resume).toEqual([2]);
		expect(plan.decision.tickets.find((t) => t.issue === 2)?.decision).toEqual({
			kind: "running",
			slot: 3,
		});
		// the questions slot stays taken, so the next ticket waits
		expect(
			plan.decision.tickets.find((t) => t.issue === 4)?.decision.kind,
		).toBe("wait");
	});

	test("leaves a live session alone", () => {
		const state = stateWith({
			tickets: { 2: { session: session("phase", 1) } },
			slots: [{ slot: 1, issue: 2 }],
		});
		const plan = tickPlan({
			tickets: [ticket(2, [label.building])],
			state,
			live: new Set([2]),
			now,
		});
		expect(plan.resume).toEqual([]);
		expect(plan.abandon).toEqual([]);
	});

	test("abandons a stopped session whose ticket was closed, skipped or unlinked, and frees its slot", () => {
		const state = stateWith({
			tickets: {
				2: { session: session("phase", 1) },
				3: { session: session("phase", 2) },
				5: { session: session("questions", 3) },
			},
			slots: [
				{ slot: 1, issue: 2 },
				{ slot: 2, issue: 3 },
				{ slot: 3, issue: 5 },
			],
		});
		const plan = tickPlan({
			tickets: [
				ticket(2, [label.building], { state: "closed" }),
				ticket(3, [label.building, label.skip]),
			],
			state,
			live: new Set(),
			now,
		});
		expect(plan.abandon.sort()).toEqual([2, 3, 5]);
		expect(plan.resume).toEqual([]);
		expect(
			plan.decision.tickets.map(({ issue, decision }) => [
				issue,
				decision.kind,
			]),
		).toEqual([
			[2, "release"],
			[3, "release"],
			[5, "release"],
		]);
	});
});

describe("pauseEnd", () => {
	test("is not over before the reset on the same account", () => {
		const state = stateWith({ pausedUntil: now + 1, pausedAccount: "a" });
		expect(pauseEnd(state, now, "a")).toBeUndefined();
	});

	test("is over at the reset", () => {
		const state = stateWith({ pausedUntil: now, pausedAccount: "a" });
		expect(pauseEnd(state, now, "a")).toBe("reset");
	});

	test("is over once another account is logged in", () => {
		const state = stateWith({ pausedUntil: now + 1, pausedAccount: "a" });
		expect(pauseEnd(state, now, "b")).toBe("account");
	});

	test("waits for the reset when either account is unknown", () => {
		expect(
			pauseEnd(stateWith({ pausedUntil: now + 1 }), now, "b"),
		).toBeUndefined();
		expect(
			pauseEnd(
				stateWith({ pausedUntil: now + 1, pausedAccount: "a" }),
				now,
				undefined,
			),
		).toBeUndefined();
	});

	test("has nothing to end without a pause", () => {
		expect(pauseEnd(stateWith({}), now, "b")).toBeUndefined();
	});
});
