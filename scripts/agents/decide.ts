import { buildStep, remainingPhases } from "./plan";
import type { Step, StepResult } from "./result";

export const label = {
	skip: "agent:skip",
	answered: "agent:answered",
	asking: "agent:asking",
	needsHuman: "agent:needs-human",
	planning: "agent:planning",
	building: "agent:building",
	shipping: "agent:shipping",
	failed: "agent:failed",
	prOpen: "agent:pr-open",
	humanReview: "human-review",
} as const;

export type Label = (typeof label)[keyof typeof label];

export const labelDefinitions: {
	name: Label;
	color: string;
	description: string;
}[] = [
	{
		name: label.skip,
		color: "cfd3d7",
		description: "Agent runner: leave alone",
	},
	{
		name: label.answered,
		color: "0e8a16",
		description: "Agent runner: the owner answered, go on",
	},
	{ name: label.asking, color: "c5def5", description: "Agent runner: asking" },
	{
		name: label.needsHuman,
		color: "d93f0b",
		description: "Agent runner: waiting for the owner's answer",
	},
	{
		name: label.planning,
		color: "1d76db",
		description: "Agent runner: planning",
	},
	{
		name: label.building,
		color: "1d76db",
		description: "Agent runner: building",
	},
	{
		name: label.shipping,
		color: "1d76db",
		description: "Agent runner: shipping",
	},
	{ name: label.failed, color: "b60205", description: "Agent runner: failed" },
	{ name: label.prOpen, color: "5319e7", description: "Agent runner: PR open" },
	{
		name: label.humanReview,
		color: "fbca04",
		description: "Opened by the agent runner, waiting for review",
	},
];

export const stepLabel = {
	questions: label.asking,
	plan: label.planning,
	phase: label.building,
	ship: label.shipping,
} as const satisfies Record<Step, Label>;

// agent:skip is the user's and is never removed by the runner
const exclusiveLabels: Label[] = [
	label.answered,
	label.asking,
	label.needsHuman,
	label.planning,
	label.building,
	label.shipping,
	label.failed,
	label.prOpen,
];

export const labelChange = (current: string[], target: Label) => ({
	add: current.includes(target) ? [] : [target],
	remove: current.filter(
		(name) => name !== target && exclusiveLabels.includes(name as Label),
	),
});

export const buildSlots: readonly number[] = [1, 2];
export const questionsSlots: readonly number[] = [3];

export type Ticket = {
	number: number;
	title: string;
	state: "open" | "closed";
	labels: string[];
	openBlockers: number[];
	/** The plan file in the ticket's worktree, if it has one. */
	plan?: string | undefined;
};

export type Lease = { slot: number; issue: number; busy: boolean };

export type TicketDecision =
	| { kind: "ignore"; reason: string }
	| { kind: "finished"; reason: string }
	| { kind: "wait"; reason: string }
	| { kind: "running"; slot: number }
	| { kind: "stop"; slot: number; reason: string }
	| { kind: "start"; slot: number; step: Step; resumed: boolean }
	| { kind: "release"; slot: number; reason: string };

export type Decision = {
	tickets: { issue: number; title: string; decision: TicketDecision }[];
	exit: boolean;
};

type Candidate = {
	ticket: Ticket;
	kind: "questions" | "build";
	resumed: boolean;
	ownSlot?: number;
};

const has = (ticket: Ticket, name: Label) => ticket.labels.includes(name);

export const stopReason = (ticket: Ticket) => {
	if (ticket.state === "closed") return "closed";
	if (has(ticket, label.skip)) return label.skip;
	if (has(ticket, label.prOpen)) return label.prOpen;
	if (has(ticket, label.failed)) return label.failed;
	return undefined;
};

const blockedReason = (ticket: Ticket) =>
	ticket.openBlockers.length > 0
		? `blocked by ${ticket.openBlockers.map((n) => `#${n}`).join(", ")}`
		: undefined;

const classify = (
	ticket: Ticket,
	lease: Lease | undefined,
): TicketDecision | Candidate => {
	if (lease?.busy) {
		return ticket.state === "closed"
			? { kind: "stop", slot: lease.slot, reason: "closed" }
			: { kind: "running", slot: lease.slot };
	}

	const stop = stopReason(ticket);
	if (lease) {
		const reason =
			stop ??
			(questionsSlots.includes(lease.slot)
				? "the questions step is over"
				: blockedReason(ticket));
		if (reason) return { kind: "release", slot: lease.slot, reason };
		return { ticket, kind: "build", resumed: false, ownSlot: lease.slot };
	}

	if (stop) {
		return stop === "closed" || stop === label.skip
			? { kind: "ignore", reason: stop }
			: { kind: "finished", reason: stop };
	}
	// A user who adds agent:answered without removing agent:needs-human has answered.
	if (has(ticket, label.answered)) {
		return { ticket, kind: "build", resumed: false };
	}
	if (has(ticket, label.needsHuman)) {
		return { kind: "wait", reason: "waiting for the owner's answer" };
	}
	if (has(ticket, label.asking)) {
		return { ticket, kind: "questions", resumed: true };
	}
	if (
		has(ticket, label.planning) ||
		has(ticket, label.building) ||
		has(ticket, label.shipping)
	) {
		return { ticket, kind: "build", resumed: true };
	}
	return { ticket, kind: "questions", resumed: false };
};

const byPriority = (candidates: Candidate[]) =>
	// Array.prototype.sort is stable, so the parent's order breaks ties
	[...candidates].sort((a, b) => Number(b.resumed) - Number(a.resumed));

export const decide = ({
	tickets,
	leases,
	paused,
}: {
	tickets: Ticket[];
	leases: Lease[];
	paused: boolean;
}): Decision => {
	const leaseOf = new Map(leases.map((lease) => [lease.issue, lease]));
	const decisions = new Map<number, TicketDecision>();
	const candidates: Candidate[] = [];

	for (const ticket of tickets) {
		const result = classify(ticket, leaseOf.get(ticket.number));
		if ("ticket" in result) candidates.push(result);
		else decisions.set(ticket.number, result);
	}

	const taken = new Set(leases.map((lease) => lease.slot));
	const assign = (
		group: Candidate[],
		slots: readonly number[],
		waitReason: string,
	) => {
		for (const candidate of byPriority(group)) {
			const issue = candidate.ticket.number;
			const step =
				candidate.kind === "questions"
					? "questions"
					: buildStep(candidate.ticket.plan);
			const slot = candidate.ownSlot ?? slots.find((free) => !taken.has(free));
			if (paused) {
				decisions.set(issue, { kind: "wait", reason: "paused" });
			} else if (slot === undefined) {
				decisions.set(issue, { kind: "wait", reason: waitReason });
			} else {
				taken.add(slot);
				decisions.set(issue, {
					kind: "start",
					slot,
					step,
					resumed: candidate.resumed,
				});
			}
		}
	};

	assign(
		candidates.filter((c) => c.kind === "questions"),
		questionsSlots,
		"waiting for the questions slot",
	);

	const build = candidates.filter((c) => c.kind === "build");
	const blocked = build.filter((c) => blockedReason(c.ticket));
	for (const candidate of blocked) {
		decisions.set(candidate.ticket.number, {
			kind: "wait",
			reason: blockedReason(candidate.ticket) ?? "",
		});
	}
	assign(
		build.filter((c) => !blocked.includes(c)),
		buildSlots,
		"waiting for a build slot",
	);

	const listed = new Set(tickets.map((ticket) => ticket.number));
	const orphans = leases
		.filter((lease) => !listed.has(lease.issue))
		.map((lease) => ({
			issue: lease.issue,
			title: "",
			decision: lease.busy
				? ({ kind: "running", slot: lease.slot } as const)
				: ({
						kind: "release",
						slot: lease.slot,
						reason: "no longer a sub-issue",
					} as const),
		}));

	const result = [
		...tickets.map((ticket) => ({
			issue: ticket.number,
			title: ticket.title,
			decision: decisions.get(ticket.number) as TicketDecision,
		})),
		...orphans,
	];

	return {
		tickets: result,
		exit:
			leases.length === 0 &&
			result.every(
				({ decision }) =>
					decision.kind === "ignore" || decision.kind === "finished",
			),
	};
};

export const agentMarker = "<!-- agent-runner -->";

export const agentComment = (step: Step, body: string) =>
	`*From the agent runner (${step} step).*\n${agentMarker}\n\n${body.trim()}\n`;

export const replaceScreenshots = (
	markdown: string,
	urls: Record<string, string>,
) =>
	markdown.replace(
		/(!\[[^\]]*\]\()screenshot:([^)\s]+)\)/g,
		(match, prefix: string, file: string) => {
			const url = urls[file];
			return url ? `${prefix}${url})` : match;
		},
	);

export const withCloses = (body: string, issue: number) =>
	new RegExp(`\\bCloses #${issue}\\b`, "i").test(body)
		? body.trim()
		: `${body.trim()}\n\nCloses #${issue}`;

export type Transition = {
	outcome: "next" | "answered" | "needs-human" | "failed" | "pr-open";
	/** The agent label to set; the other runner labels are removed. */
	label?: Label;
	comment?: { body: string; screenshots: string[] };
	pr?: { title: string; body: string };
	slot: "keep" | "free";
	line: string;
};

const failedTransition = (
	issue: number,
	step: Step,
	summary: string,
	logPath: string,
): Transition => ({
	outcome: "failed",
	label: label.failed,
	comment: {
		body: agentComment(
			step,
			`The ${step} step failed: ${summary}\n\nSession log on the runner's machine: \`${logPath}\``,
		),
		screenshots: [],
	},
	slot: "free",
	line: `#${issue} ${step} failed: ${summary}`,
});

export const transition = ({
	issue,
	step,
	result,
	logPath,
	planBefore,
	planAfter,
}: {
	issue: number;
	step: Step;
	result: StepResult;
	logPath: string;
	/** The worktree's plan file before and after a build step. */
	planBefore?: string;
	planAfter?: string;
}): Transition => {
	if (result.status === "failed") {
		return failedTransition(issue, step, result.summary, logPath);
	}

	if (result.status === "needs_human") {
		return {
			outcome: "needs-human",
			label: label.needsHuman,
			comment: {
				body: agentComment(step, result.comment ?? result.summary),
				screenshots: result.screenshots ?? [],
			},
			slot: "free",
			line: `#${issue} ${step} needs the owner: ${result.summary}`,
		};
	}

	switch (step) {
		case "questions":
			return {
				outcome: "answered",
				label: label.answered,
				comment: {
					body: agentComment(step, `Nothing to decide: ${result.summary}`),
					screenshots: [],
				},
				slot: "free",
				line: `#${issue} questions: nothing to decide`,
			};
		case "plan":
			if (planAfter === undefined) {
				return failedTransition(
					issue,
					step,
					"the plan step finished without writing the plan file",
					logPath,
				);
			}
			try {
				if (remainingPhases(planAfter).length === 0) {
					throw new Error("the plan has no todo phases");
				}
			} catch (error) {
				return failedTransition(
					issue,
					step,
					`the plan step wrote a plan the runner can't use: ${error instanceof Error ? error.message : String(error)}`,
					logPath,
				);
			}
			return {
				outcome: "next",
				slot: "keep",
				line: `#${issue} planned: ${result.summary}`,
			};
		case "phase": {
			const left = (plan: string | undefined) => {
				try {
					return plan === undefined ? 0 : remainingPhases(plan).length;
				} catch {
					return 0;
				}
			};
			if (planAfter === undefined || left(planAfter) >= left(planBefore)) {
				return failedTransition(
					issue,
					step,
					"the phase step finished without marking a phase done in the plan",
					logPath,
				);
			}
			return {
				outcome: "next",
				slot: "keep",
				line: `#${issue} phase done: ${result.summary}`,
			};
		}
		case "ship":
			return {
				outcome: "pr-open",
				label: label.prOpen,
				pr: {
					title: result.prTitle ?? "",
					body: withCloses(result.prBody ?? "", issue),
				},
				slot: "free",
				line: `#${issue} shipped: ${result.prTitle}`,
			};
	}
};
