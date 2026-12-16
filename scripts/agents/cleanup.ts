import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { label } from "./decide";
import type { Github, PrFacts } from "./github";
import { type RunnerState, type TicketState, ticketRunsDir } from "./state";
import {
	branchTip,
	canonicalPath,
	commitsBeyond,
	defaultBase,
	deleteLocalBranch,
	pathExists,
	removalRefusal,
	removeWorktree,
	worktreeList,
	worktreeStatus,
} from "./worktrees";

export const transientLabels: string[] = [
	label.answered,
	label.asking,
	label.needsHuman,
	label.planning,
	label.building,
	label.shipping,
];

export type WorktreeFacts = {
	path: string;
	exists: boolean;
	/** `git status --porcelain` output, empty when clean or missing. */
	status: string;
};

export type BranchFacts = {
	name: string;
	/** The local tip, undefined when the local branch doesn't exist. */
	tip: string | undefined;
	/** Worktrees that have the branch checked out. */
	checkedOutAt: string[];
	/** Commits that neither origin/master nor the ticket's base has; undefined when not counted. */
	extraCommits: number | undefined;
	/** The tip on GitHub, undefined when it isn't there or wasn't looked up. */
	remoteTip: string | undefined;
};

export type TicketFacts = {
	issue: number;
	entry: TicketState;
	state: "open" | "closed";
	labels: string[];
	pr: PrFacts | undefined;
	/** A session process for the ticket is running. */
	live: boolean;
	worktree: WorktreeFacts | undefined;
	branch: BranchFacts | undefined;
};

export type CleanupFacts = {
	tickets: TicketFacts[];
	/** Every issue in state.json, including those whose facts couldn't be read. */
	recorded: number[];
	leases: { slot: number; issue: number }[];
	mainCheckout: string;
	worktreesRoot: string;
	/** The paths `git worktree list` knows. */
	registered: string[];
	protectedBranches: string[];
};

export type CleanupAction =
	| { kind: "stop"; issue: number }
	| { kind: "drop-session"; issue: number }
	| { kind: "release"; issue: number; slot: number }
	| { kind: "remove-worktree"; issue: number; path: string }
	| { kind: "forget-worktree"; issue: number; path: string }
	| { kind: "delete-branch"; issue: number; branch: string; tip: string }
	| { kind: "delete-remote-branch"; issue: number; branch: string; sha: string }
	| { kind: "remove-labels"; issue: number; labels: string[] }
	| { kind: "forget"; issue: number };

export type Kept = { issue: number; text: string };

const planTicket = (facts: CleanupFacts, ticket: TicketFacts) => {
	const actions: CleanupAction[] = [];
	const kept: string[] = [];
	const { issue, entry, pr, worktree, branch } = ticket;
	const merged = pr?.merged === true;
	const closed = ticket.state === "closed";
	const done = closed || merged;

	if (ticket.live) {
		if (done) actions.push({ kind: "stop", issue });
		return { actions, kept };
	}

	const worktreeMissing = worktree !== undefined && !worktree.exists;
	if (done && entry.session) actions.push({ kind: "drop-session", issue });
	if (done || worktreeMissing) {
		for (const lease of facts.leases) {
			if (lease.issue === issue) {
				actions.push({ kind: "release", issue, slot: lease.slot });
			}
		}
	}

	const adopted =
		entry.adopted === true &&
		(worktree?.exists === true || branch?.tip !== undefined);
	if (adopted) {
		kept.push(
			"worktree and branch: the runner found them rather than making them",
		);
	}

	/** Plans the worktree's removal and says whether it will be gone. */
	const planWorktree = () => {
		if (!worktree) return true;
		const refusal = removalRefusal({
			path: worktree.path,
			mainCheckout: facts.mainCheckout,
			root: facts.worktreesRoot,
			registered: facts.registered,
			status: worktree.status,
		});
		if (
			!worktree.exists &&
			refusal === "it is not a worktree of this repository"
		) {
			actions.push({ kind: "forget-worktree", issue, path: worktree.path });
			return true;
		}
		if (refusal) {
			kept.push(`worktree ${worktree.path} and its branch: ${refusal}`);
			return false;
		}
		actions.push({ kind: "remove-worktree", issue, path: worktree.path });
		return true;
	};

	if (!done) {
		if (worktreeMissing && !adopted) planWorktree();
		const has = (name: string) => ticket.labels.includes(name);
		if (has(label.failed)) {
			if (worktree?.exists || branch?.tip) {
				kept.push(
					"worktree and branch, for debugging until the issue closes (agent:failed)",
				);
			}
		} else if (pr?.state === "closed") {
			kept.push(
				`worktree and branch: PR #${pr.number} was closed without merging and the issue is open`,
			);
		} else if (has(label.skip) && worktree?.exists) {
			kept.push(
				"worktree: agent:skip was added while the ticket was in progress",
			);
		} else if (pr?.state === "open") {
			if (!adopted && worktree?.exists) planWorktree();
			kept.push(`branch: PR #${pr.number} is open`);
		}
		return { actions, kept };
	}

	const openPrOnClosedIssue = pr?.state === "open";
	if (openPrOnClosedIssue) {
		kept.push(
			`branch, local and remote: PR #${pr.number} is still open on the closed issue`,
		);
	}

	const worktreeGone = adopted ? false : planWorktree();
	if (worktreeGone && !adopted && !openPrOnClosedIssue && branch?.tip) {
		const elsewhere = branch.checkedOutAt.filter(
			(path) => !worktree || resolve(path) !== resolve(worktree.path),
		);
		const bases = [defaultBase, entry.base]
			.filter((base, i, all) => base && all.indexOf(base) === i)
			.join(" or ");
		if (facts.protectedBranches.includes(branch.name)) {
			kept.push(`branch ${branch.name}: it is protected`);
		} else if (elsewhere.length > 0) {
			kept.push(
				`branch ${branch.name}: it is checked out at ${elsewhere.join(", ")}`,
			);
		} else if (merged) {
			if (branch.tip === pr.headSha) {
				actions.push({
					kind: "delete-branch",
					issue,
					branch: branch.name,
					tip: branch.tip,
				});
			} else {
				kept.push(
					`branch ${branch.name}: it has commits that aren't in merged PR #${pr.number}`,
				);
			}
		} else if (branch.extraCommits === 0) {
			actions.push({
				kind: "delete-branch",
				issue,
				branch: branch.name,
				tip: branch.tip,
			});
		} else {
			const why = pr
				? `PR #${pr.number} was closed without merging`
				: "no PR merged it";
			kept.push(
				`branch ${branch.name}: it has ${branch.extraCommits ?? "uncounted"} commit(s) not in ${bases}, and ${why}`,
			);
		}
	}

	if (!openPrOnClosedIssue && branch?.remoteTip !== undefined) {
		if (merged && branch.remoteTip === pr.headSha) {
			actions.push({
				kind: "delete-remote-branch",
				issue,
				branch: branch.name,
				sha: branch.remoteTip,
			});
		} else {
			kept.push(
				`remote branch ${branch.name}: ${merged ? `its tip isn't merged PR #${pr.number}'s head` : "no PR merged it"}`,
			);
		}
	}

	if (closed) {
		const remove = ticket.labels.filter((name) =>
			transientLabels.includes(name),
		);
		if (remove.length > 0) {
			actions.push({ kind: "remove-labels", issue, labels: remove });
		}
		if (kept.length === 0) actions.push({ kind: "forget", issue });
	} else {
		kept.push(
			`issue and its labels: PR #${pr?.number} is merged but the issue is open`,
		);
	}
	return { actions, kept };
};

/** What the sweep does for the tickets in state.json, and what it keeps and why. */
export const planCleanup = (facts: CleanupFacts) => {
	const actions: CleanupAction[] = [];
	const kept: Kept[] = [];
	for (const ticket of facts.tickets) {
		const planned = planTicket(facts, ticket);
		actions.push(...planned.actions);
		kept.push(...planned.kept.map((text) => ({ issue: ticket.issue, text })));
	}
	const recorded = new Set(facts.recorded);
	for (const lease of facts.leases) {
		if (!recorded.has(lease.issue)) {
			actions.push({ kind: "release", issue: lease.issue, slot: lease.slot });
		}
	}
	return { actions, kept };
};

export const describeAction = (action: CleanupAction) => {
	switch (action.kind) {
		case "stop":
			return "stop its session: the ticket is done";
		case "drop-session":
			return "drop its stopped session";
		case "release":
			return `free slot ${action.slot}`;
		case "remove-worktree":
			return `remove worktree ${action.path}`;
		case "forget-worktree":
			return `forget worktree ${action.path}, which is gone`;
		case "delete-branch":
			return `delete branch ${action.branch}`;
		case "delete-remote-branch":
			return `delete remote branch ${action.branch}`;
		case "remove-labels":
			return `remove labels ${action.labels.join(", ")}`;
		case "forget":
			return "delete its logs and state entry";
	}
};

export const gatherFacts = async ({
	github,
	state,
	live,
	listed,
	mainCheckout,
	worktreesRoot,
	protectedBranches,
	beforeCounting,
	say,
}: {
	github: Github;
	state: RunnerState;
	live: ReadonlySet<number>;
	/** Issue state and labels already loaded this tick, to save API calls. */
	listed: ReadonlyMap<number, { state: "open" | "closed"; labels: string[] }>;
	mainCheckout: string;
	worktreesRoot: string;
	protectedBranches: string[];
	/** Runs once before the first commit count, to fetch origin/master. */
	beforeCounting: () => Promise<void>;
	say: (text: string) => void;
}): Promise<CleanupFacts> => {
	const worktrees = await worktreeList();
	const tickets: TicketFacts[] = [];
	for (const [key, entry] of Object.entries(state.tickets)) {
		const issue = Number(key);
		try {
			const known = listed.get(issue) ?? (await github.getIssue(issue));
			const pr = entry.pr ? await github.getPr(entry.pr) : undefined;
			const done = known.state === "closed" || pr?.merged === true;

			let worktree: WorktreeFacts | undefined;
			if (entry.worktree) {
				const path = await canonicalPath(entry.worktree);
				worktree = {
					path,
					exists: await pathExists(path),
					status: await worktreeStatus(path).catch(() => "git status failed"),
				};
			}

			let branch: BranchFacts | undefined;
			if (entry.branch) {
				const tip = await branchTip(entry.branch);
				let extraCommits: number | undefined;
				if (done && tip && !pr?.merged) {
					await beforeCounting();
					extraCommits = await commitsBeyond(entry.branch, [
						defaultBase,
						...(entry.base ? [entry.base] : []),
					]);
				}
				branch = {
					name: entry.branch,
					tip,
					checkedOutAt: worktrees
						.filter((w) => w.branch === entry.branch)
						.map((w) => w.path),
					extraCommits,
					remoteTip: done
						? await github.remoteBranchTip(entry.branch)
						: undefined,
				};
			}

			tickets.push({
				issue,
				entry,
				state: known.state,
				labels: known.labels,
				pr,
				live: live.has(issue),
				worktree,
				branch,
			});
		} catch (error) {
			say(
				`#${issue} cleanup skipped this time: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}
	return {
		tickets,
		recorded: Object.keys(state.tickets).map(Number),
		leases: state.slots,
		mainCheckout,
		worktreesRoot,
		registered: worktrees.map((w) => w.path),
		protectedBranches,
	};
};

export type CleanupDeps = {
	github: Github;
	state: RunnerState;
	save: () => Promise<void>;
	releaseSlot: (issue: number, slot: number) => Promise<void>;
	stopSession: (issue: number) => void;
	/** Closes the playwright-cli sessions started from a worktree. */
	closeBrowsers: (worktree: string) => Promise<void>;
	protectedBranches: string[];
	say: (text: string) => void;
};

const applyAction = async (action: CleanupAction, deps: CleanupDeps) => {
	const { state } = deps;
	const { issue } = action;
	const entry = state.tickets[issue];
	switch (action.kind) {
		case "stop":
			deps.stopSession(issue);
			return;
		case "drop-session":
			if (entry) entry.session = undefined;
			await deps.save();
			return;
		case "release":
			await deps.releaseSlot(issue, action.slot);
			return;
		case "remove-worktree":
			if (await pathExists(action.path)) await deps.closeBrowsers(action.path);
			await removeWorktree(action.path);
			if (entry) entry.worktree = undefined;
			await deps.save();
			return;
		case "forget-worktree":
			if (entry) entry.worktree = undefined;
			await deps.save();
			return;
		case "delete-branch":
			if (deps.protectedBranches.includes(action.branch)) {
				throw new Error(`${action.branch} is protected`);
			}
			await deleteLocalBranch(action.branch, action.tip);
			return;
		case "delete-remote-branch": {
			const result = await deps.github.deleteBranch(action.branch, action.sha);
			if (result === "moved") {
				throw new Error(
					`the remote branch ${action.branch} moved since the PR merged; kept`,
				);
			}
			return;
		}
		case "remove-labels":
			await deps.github.changeLabels(issue, { add: [], remove: action.labels });
			return;
		case "forget":
			await rm(ticketRunsDir(issue), { recursive: true, force: true });
			delete state.tickets[issue];
			state.slots = state.slots.filter((lease) => lease.issue !== issue);
			await deps.save();
			return;
	}
};

/** Applies the actions in order; a failed action skips the rest of its ticket's. */
export const applyCleanup = async (
	actions: CleanupAction[],
	deps: CleanupDeps,
) => {
	const failed = new Set<number>();
	for (const action of actions) {
		if (failed.has(action.issue)) continue;
		if (action.kind !== "stop") {
			deps.say(`#${action.issue} ${describeAction(action)}`);
		}
		try {
			await applyAction(action, deps);
		} catch (error) {
			failed.add(action.issue);
			deps.say(
				`#${action.issue} cleanup stopped: ${error instanceof Error ? error.message : String(error)}`,
			);
		}
	}
};
