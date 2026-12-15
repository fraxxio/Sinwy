import { describe, expect, test } from "bun:test";
import {
	type BranchFacts,
	type CleanupAction,
	type CleanupFacts,
	planCleanup,
	type TicketFacts,
} from "../cleanup";
import { label } from "../decide";

const mainCheckout = "/repo";
const worktreesRoot = "/w";
const pathOf = (issue: number) => `/w/${issue}-ticket`;
const branchOf = (issue: number) => `${issue}-ticket`;

const branchFacts = (
	issue: number,
	extra: Partial<BranchFacts> = {},
): BranchFacts => ({
	name: branchOf(issue),
	tip: "tip",
	checkedOutAt: [pathOf(issue)],
	extraCommits: 0,
	remoteTip: undefined,
	...extra,
});

const ticket = (
	issue: number,
	extra: Partial<TicketFacts> = {},
): TicketFacts => ({
	issue,
	entry: {
		worktree: pathOf(issue),
		branch: branchOf(issue),
		base: "agent-runner",
	},
	state: "closed",
	labels: [],
	pr: undefined,
	live: false,
	worktree: { path: pathOf(issue), exists: true, status: "" },
	branch: branchFacts(issue),
	...extra,
});

const merged = (issue: number, headSha = "tip") => ({
	number: issue + 1000,
	state: "closed" as const,
	merged: true,
	headSha,
});

const factsFor = (
	tickets: TicketFacts[],
	extra: Partial<CleanupFacts> = {},
): CleanupFacts => ({
	tickets,
	recorded: tickets.map((t) => t.issue),
	leases: [],
	mainCheckout,
	worktreesRoot,
	registered: [
		mainCheckout,
		...tickets.flatMap((t) => (t.worktree ? [t.worktree.path] : [])),
	],
	protectedBranches: ["master", "agent-runner"],
	...extra,
});

const plan = (tickets: TicketFacts[], extra: Partial<CleanupFacts> = {}) =>
	planCleanup(factsFor(tickets, extra));

const kinds = (actions: CleanupAction[], issue?: number) =>
	actions
		.filter((action) => issue === undefined || action.issue === issue)
		.map((action) => action.kind);

/** What the facts look like after the sweep applied `actions`. */
const applied = (facts: CleanupFacts, actions: CleanupAction[]) => {
	const next: CleanupFacts = structuredClone(facts);
	for (const action of actions) {
		const t = next.tickets.find((x) => x.issue === action.issue);
		switch (action.kind) {
			case "stop":
				if (t) t.live = false;
				break;
			case "drop-session":
				if (t) t.entry.session = undefined;
				break;
			case "release":
				next.leases = next.leases.filter((l) => l.slot !== action.slot);
				break;
			case "remove-worktree":
			case "forget-worktree":
				next.registered = next.registered.filter((p) => p !== action.path);
				if (t) {
					t.worktree = undefined;
					t.entry.worktree = undefined;
					if (t.branch) {
						t.branch.checkedOutAt = t.branch.checkedOutAt.filter(
							(p) => p !== action.path,
						);
					}
				}
				break;
			case "delete-branch":
				if (t?.branch) t.branch.tip = undefined;
				break;
			case "delete-remote-branch":
				if (t?.branch) t.branch.remoteTip = undefined;
				break;
			case "remove-labels":
				if (t) t.labels = t.labels.filter((l) => !action.labels.includes(l));
				break;
			case "forget":
				next.tickets = next.tickets.filter((x) => x.issue !== action.issue);
				next.recorded = next.recorded.filter((i) => i !== action.issue);
				break;
		}
	}
	return next;
};

describe("guards", () => {
	test("never removes the main checkout or a dirty worktree, nor deletes their branches", () => {
		const atMain = ticket(1, {
			worktree: { path: mainCheckout, exists: true, status: "" },
		});
		const dirty = ticket(2, {
			worktree: { path: pathOf(2), exists: true, status: " M src/a.ts" },
		});
		const { actions, kept } = plan([atMain, dirty]);
		expect(
			actions.filter(
				(a) => a.kind === "remove-worktree" || a.kind === "delete-branch",
			),
		).toEqual([]);
		expect(kinds(actions)).not.toContain("forget");
		expect(kept).toEqual([
			{
				issue: 1,
				text: `worktree ${mainCheckout} and its branch: it is the main checkout`,
			},
			{
				issue: 2,
				text: `worktree ${pathOf(2)} and its branch: it has uncommitted changes`,
			},
		]);
	});

	test("touches nothing that state.json doesn't record", () => {
		const facts = factsFor([ticket(1)]);
		facts.registered.push("/w/9-unrecorded");
		const { actions } = planCleanup(facts);
		expect(new Set(actions.map((a) => a.issue))).toEqual(new Set([1]));
		for (const action of actions) {
			if (action.kind === "remove-worktree") {
				expect(action.path).toBe(pathOf(1));
			}
			if (action.kind === "delete-branch") {
				expect(action.branch).toBe(branchOf(1));
			}
		}
	});

	test("never deletes a protected or checked-out-elsewhere branch", () => {
		const base = ticket(1, {
			branch: branchFacts(1, { name: "agent-runner" }),
		});
		const elsewhere = ticket(2, {
			branch: branchFacts(2, { checkedOutAt: [pathOf(2), mainCheckout] }),
		});
		const { actions, kept } = plan([base, elsewhere]);
		expect(kinds(actions)).not.toContain("delete-branch");
		expect(kept.map((k) => k.text)).toEqual([
			"branch agent-runner: it is protected",
			`branch ${branchOf(2)}: it is checked out at ${mainCheckout}`,
		]);
		expect(kinds(actions, 2)).toContain("remove-worktree");
	});

	test("keeps an adopted worktree and branch", () => {
		const adopted = ticket(1, {
			entry: { ...ticket(1).entry, adopted: true },
		});
		const { actions, kept } = plan([adopted]);
		expect(kinds(actions)).toEqual([]);
		expect(kept[0]?.text).toContain("found them rather than making them");
	});
});

describe("branches", () => {
	test("a merged PR whose head is the local and remote tip deletes both", () => {
		const t = ticket(1, {
			pr: merged(1),
			branch: branchFacts(1, { remoteTip: "tip" }),
		});
		const { actions, kept } = plan([t]);
		expect(actions).toContainEqual({
			kind: "delete-branch",
			issue: 1,
			branch: branchOf(1),
			tip: "tip",
		});
		expect(actions).toContainEqual({
			kind: "delete-remote-branch",
			issue: 1,
			branch: branchOf(1),
			sha: "tip",
		});
		expect(kept).toEqual([]);
	});

	test("never deletes a branch whose tip differs from the merged PR's head", () => {
		const t = ticket(1, {
			pr: merged(1, "pr-head"),
			branch: branchFacts(1, { remoteTip: "other" }),
		});
		const { actions, kept } = plan([t]);
		expect(kinds(actions)).not.toContain("delete-branch");
		expect(kinds(actions)).not.toContain("delete-remote-branch");
		expect(kinds(actions)).not.toContain("forget");
		expect(kept.map((k) => k.text)).toEqual([
			`branch ${branchOf(1)}: it has commits that aren't in merged PR #1001`,
			`remote branch ${branchOf(1)}: its tip isn't merged PR #1001's head`,
		]);
	});

	test.each([
		[3, undefined],
		[undefined, undefined],
		[2, { number: 5, state: "closed" as const, merged: false, headSha: "tip" }],
	])("never deletes a branch with %p uncounted or extra commits and no merged PR", (extraCommits, pr) => {
		const t = ticket(1, {
			pr,
			branch: branchFacts(1, { extraCommits }),
		});
		const { actions, kept } = plan([t]);
		expect(kinds(actions)).toEqual(["remove-worktree"]);
		expect(kept).toHaveLength(1);
		expect(kept[0]?.text).toContain(`branch ${branchOf(1)}: it has`);
	});

	test("a closed ticket whose branch has nothing beyond its base is cleaned up completely", () => {
		const t = ticket(1, {
			labels: [label.needsHuman, label.skip, "bug"],
			entry: { ...ticket(1).entry, session: undefined },
		});
		const { actions, kept } = plan([t], {
			leases: [{ slot: 3, issue: 1 }],
		});
		expect(kept).toEqual([]);
		expect(actions).toEqual([
			{ kind: "release", issue: 1, slot: 3 },
			{ kind: "remove-worktree", issue: 1, path: pathOf(1) },
			{ kind: "delete-branch", issue: 1, branch: branchOf(1), tip: "tip" },
			{ kind: "remove-labels", issue: 1, labels: [label.needsHuman] },
			{ kind: "forget", issue: 1 },
		]);
	});

	test("an unpushed remote branch without a merged PR is kept", () => {
		const t = ticket(1, {
			branch: branchFacts(1, { remoteTip: "tip" }),
		});
		const { actions, kept } = plan([t]);
		expect(kinds(actions)).not.toContain("delete-remote-branch");
		expect(kinds(actions)).not.toContain("forget");
		expect(kept.map((k) => k.text)).toEqual([
			`remote branch ${branchOf(1)}: no PR merged it`,
		]);
	});
});

describe("tickets", () => {
	test("a ticket closed while its session runs only gets a stop", () => {
		const facts = factsFor([ticket(1, { live: true })], {
			leases: [{ slot: 1, issue: 1 }],
		});
		expect(planCleanup(facts).actions).toEqual([{ kind: "stop", issue: 1 }]);
		expect(
			planCleanup(factsFor([ticket(1, { state: "open", live: true })])).actions,
		).toEqual([]);
	});

	test("after the stop, the session is dropped and the slot freed before the worktree goes", () => {
		const t = ticket(1, {
			entry: {
				...ticket(1).entry,
				session: {
					id: "id",
					step: "phase",
					slot: 1,
					log: "",
					activeMs: 0,
					started: true,
				},
			},
		});
		expect(
			kinds(plan([t], { leases: [{ slot: 1, issue: 1 }] }).actions),
		).toEqual([
			"drop-session",
			"release",
			"remove-worktree",
			"delete-branch",
			"forget",
		]);
	});

	test("an open PR's clean worktree is removed and its branch kept", () => {
		const pr = {
			number: 9,
			state: "open" as const,
			merged: false,
			headSha: "tip",
		};
		const clean = ticket(1, { state: "open", labels: [label.prOpen], pr });
		const dirty = ticket(2, {
			state: "open",
			labels: [label.prOpen],
			pr,
			worktree: { path: pathOf(2), exists: true, status: "?? x" },
		});
		const { actions, kept } = plan([clean, dirty]);
		expect(actions).toEqual([
			{ kind: "remove-worktree", issue: 1, path: pathOf(1) },
		]);
		expect(kept).toEqual([
			{ issue: 1, text: "branch: PR #9 is open" },
			{
				issue: 2,
				text: `worktree ${pathOf(2)} and its branch: it has uncommitted changes`,
			},
			{ issue: 2, text: "branch: PR #9 is open" },
		]);
	});

	test("an open failed, skipped or in-progress ticket is left alone", () => {
		const { actions, kept } = plan([
			ticket(1, { state: "open", labels: [label.failed] }),
			ticket(2, { state: "open", labels: [label.skip] }),
			ticket(3, { state: "open", labels: [label.building] }),
		]);
		expect(actions).toEqual([]);
		expect(kept.map((k) => k.issue)).toEqual([1, 2]);
	});

	test("a merged PR on an open issue cleans up the branch and worktree but not the labels", () => {
		const t = ticket(1, {
			state: "open",
			labels: [label.prOpen, label.building],
			pr: merged(1),
		});
		const { actions, kept } = plan([t]);
		expect(kinds(actions)).toEqual(["remove-worktree", "delete-branch"]);
		expect(kept.map((k) => k.text)).toEqual([
			"issue and its labels: PR #1001 is merged but the issue is open",
		]);
	});

	test("an open PR on a closed issue keeps the branch", () => {
		const t = ticket(1, {
			pr: { number: 9, state: "open", merged: false, headSha: "tip" },
			branch: branchFacts(1, { remoteTip: "tip" }),
		});
		const { actions, kept } = plan([t]);
		expect(kinds(actions)).toEqual(["remove-worktree"]);
		expect(kept.map((k) => k.text)).toEqual([
			"branch, local and remote: PR #9 is still open on the closed issue",
		]);
	});

	test("a worktree deleted by hand is dropped from git, then the branch rules apply", () => {
		const registered = ticket(1, {
			worktree: { path: pathOf(1), exists: false, status: "" },
		});
		const unregistered = ticket(2, {
			worktree: { path: pathOf(2), exists: false, status: "" },
		});
		const facts = factsFor([registered, unregistered]);
		facts.registered = facts.registered.filter((p) => p !== pathOf(2));
		const { actions } = planCleanup(facts);
		expect(kinds(actions, 1)).toEqual([
			"remove-worktree",
			"delete-branch",
			"forget",
		]);
		expect(kinds(actions, 2)).toEqual([
			"forget-worktree",
			"delete-branch",
			"forget",
		]);
	});

	test("leases for unrecorded issues and gone worktrees are freed", () => {
		const gone = ticket(1, {
			state: "open",
			labels: [label.building],
			worktree: { path: pathOf(1), exists: false, status: "" },
		});
		const active = ticket(2, { state: "open", labels: [label.building] });
		const { actions } = plan([gone, active], {
			leases: [
				{ slot: 1, issue: 1 },
				{ slot: 2, issue: 2 },
				{ slot: 3, issue: 42 },
			],
		});
		expect(actions).toEqual([
			{ kind: "release", issue: 1, slot: 1 },
			{ kind: "remove-worktree", issue: 1, path: pathOf(1) },
			{ kind: "release", issue: 42, slot: 3 },
		]);
	});
});

test("the sweep is idempotent", () => {
	const pr = { number: 9, state: "open" as const, merged: false, headSha: "t" };
	const facts = factsFor(
		[
			ticket(1, { labels: [label.asking, label.failed] }),
			ticket(2, {
				pr: merged(2),
				branch: branchFacts(2, { remoteTip: "tip" }),
			}),
			ticket(3, {
				worktree: { path: pathOf(3), exists: true, status: " M a" },
			}),
			ticket(4, { state: "open", labels: [label.prOpen], pr }),
			ticket(5, { state: "open", pr: merged(5) }),
			ticket(6, { branch: branchFacts(6, { extraCommits: 4 }) }),
			ticket(7, { worktree: { path: pathOf(7), exists: false, status: "" } }),
			ticket(8, { state: "open", labels: [label.failed] }),
		],
		{
			leases: [
				{ slot: 1, issue: 1 },
				{ slot: 3, issue: 99 },
			],
		},
	);
	const first = planCleanup(facts);
	expect(first.actions.length).toBeGreaterThan(0);
	const second = planCleanup(applied(facts, first.actions));
	expect(second.actions).toEqual([]);
	expect(second.kept).toEqual(first.kept);
});
