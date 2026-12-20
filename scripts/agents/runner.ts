import { randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { chmod, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import {
	currentAccount,
	parseLines,
	parseSession,
	runSession,
	type SessionOutcome,
	type SessionRun,
	sessionArgs,
} from "./claude";
import {
	applyCleanup,
	describeAction,
	gatherFacts,
	type Kept,
	planCleanup,
} from "./cleanup";
import {
	type Decision,
	label,
	labelChange,
	replaceScreenshots,
	stepLabel,
	type Ticket,
	type TicketDecision,
	type Transition,
	transition,
} from "./decide";
import { createGithub, pushCommand } from "./github";
import { pauseEnd, tickPlan } from "./loop";
import { planPath } from "./plan";
import type { Step, StepResult } from "./result";
import {
	loadState,
	type RunnerState,
	runsDir,
	saveState,
	ticketRunsDir,
	ticketState,
} from "./state";
import {
	createWorktree,
	currentBranch,
	defaultBase,
	discardPlan,
	fetchMaster,
	findWorktree,
	readPlan,
	repoRoot,
	worktreesRoot,
} from "./worktrees";

const pollMs = 60_000;
const stepLimitMs = 3 * 60 * 60 * 1000;
// Used when a usage-limit stop doesn't say when the limit resets
const unknownResetMs = 30 * 60 * 1000;
const resetMarginMs = 60_000;

const describe = (decision: TicketDecision) => {
	switch (decision.kind) {
		case "ignore":
		case "finished":
			return `skip (${decision.reason})`;
		case "wait":
			return `wait: ${decision.reason}`;
		case "running":
			return `running in slot ${decision.slot}`;
		case "stop":
			return `stop the session in slot ${decision.slot}: ${decision.reason}`;
		case "start":
			return `${decision.resumed ? "resume" : "start"} ${decision.step} in slot ${decision.slot}`;
		case "release":
			return `free slot ${decision.slot}: ${decision.reason}`;
	}
};

const prompts: Record<Step, (issue: number) => string> = {
	questions: (issue) => `/ticket-questions ${issue}`,
	plan: (issue) =>
		`/implementation-plan for GitHub issue #${issue}. Read it and its comments with \`gh issue view ${issue} --comments\`. Write the plan to ${planPath(issue)} and its log to docs/issue-${issue}-log.md. Take the product decisions from the owner's comments on the issue.`,
	phase: (issue) => `/implementation-phase ${planPath(issue)}`,
	ship: (issue) => `/ticket-ship ${issue}`,
};

const time = (ms = Date.now()) => new Date(ms).toTimeString().slice(0, 8);
const say = (text: string) => console.log(`${time()} ${text}`);
const message = (error: unknown) =>
	error instanceof Error ? error.message : String(error);
const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

const exec = async (cmd: string[], cwd: string, logPath?: string) => {
	const proc = Bun.spawn(cmd, {
		cwd,
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	if (logPath) {
		await mkdir(dirname(logPath), { recursive: true });
		await writeFile(logPath, `$ ${cmd.join(" ")}\n${stdout}${stderr}`);
	}
	if (code !== 0) {
		const detail = logPath ? `see ${logPath}` : stderr.trim();
		throw new Error(
			`${cmd.slice(0, 4).join(" ")} exited with ${code}: ${detail}`,
		);
	}
};

const parseArgs = (args: string[]) => {
	const baseIndex = args.indexOf("--base");
	const base =
		args.find((arg) => arg.startsWith("--base="))?.slice("--base=".length) ??
		(baseIndex >= 0 ? args[baseIndex + 1] : undefined) ??
		defaultBase;
	const parent = Number(
		args.find(
			(arg, i) => /^\d+$/.test(arg) && (baseIndex < 0 || i !== baseIndex + 1),
		),
	);
	return {
		parent,
		base,
		dryRun: args.includes("--dry-run"),
		cleanupOnly: args.includes("--cleanup-only"),
	};
};

const { parent, base, dryRun, cleanupOnly } = parseArgs(process.argv.slice(2));
if (!parent && !cleanupOnly) {
	console.error(
		"Usage: bun run agents <parent issue> [--dry-run] [--base <ref>] | bun run agents --cleanup-only [--dry-run]",
	);
	process.exit(1);
}

const github = createGithub();
const state: RunnerState = await loadState();
const mainCheckout = await realpath(repoRoot);
const protectedBranches = [
	...new Set([
		"master",
		base,
		await currentBranch(),
		...Object.values(state.tickets).flatMap((entry) =>
			entry.base ? [entry.base] : [],
		),
	]),
];

let fetched: Promise<void> | undefined;
const fetchMasterOnce = () => {
	fetched ??= dryRun
		? Promise.resolve()
		: fetchMaster().then(
				() => undefined,
				(error) => say(`Couldn't fetch origin/master: ${message(error)}`),
			);
	return fetched;
};

const cleanupFacts = (tickets: Ticket[], live: ReadonlySet<number>) =>
	gatherFacts({
		github,
		state,
		live,
		listed: new Map(tickets.map((ticket) => [ticket.number, ticket])),
		mainCheckout,
		worktreesRoot,
		protectedBranches,
		beforeCounting: fetchMasterOnce,
		say,
	});

const loadTickets = async (): Promise<Ticket[]> =>
	Promise.all(
		(await github.listTickets(parent)).map(async (ticket) => ({
			...ticket,
			plan: await readPlan(
				state.tickets[ticket.number]?.worktree ??
					(await findWorktree(ticket.number)),
				ticket.number,
			),
		})),
	);

const printDecision = (decision: Decision) => {
	for (const { issue, title, decision: d } of decision.tickets) {
		console.log(`#${issue} ${describe(d)}  (${title})`);
	}
	if (decision.exit) console.log("Nothing left to do.");
};

if (dryRun) {
	const tickets = cleanupOnly ? [] : await loadTickets();
	if (!cleanupOnly) {
		const plan = tickPlan({ tickets, state, live: new Set(), now: Date.now() });
		printDecision(plan.decision);
		for (const issue of plan.resume) {
			console.log(`#${issue} resume its session`);
		}
		for (const issue of plan.abandon) {
			console.log(`#${issue} abandon its stopped session`);
		}
	}
	const cleanup = planCleanup(await cleanupFacts(tickets, new Set()));
	for (const action of cleanup.actions) {
		console.log(`#${action.issue} cleanup: ${describeAction(action)}`);
	}
	for (const { issue, text } of cleanup.kept) {
		console.log(`#${issue} cleanup keeps ${text}`);
	}
	process.exit(0);
}

const lockFile = join(runsDir, "runner.pid");
const isAlive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch (error) {
		return (error as NodeJS.ErrnoException).code === "EPERM";
	}
};
const holder = Number(
	(await readFile(lockFile, "utf8").catch(() => "")).trim(),
);
if (holder && holder !== process.pid && isAlive(holder)) {
	console.error(
		`Another agent runner is running (pid ${holder}); stop it first.`,
	);
	process.exit(1);
}
// session logs hold whole transcripts
await mkdir(runsDir, { recursive: true });
await chmod(runsDir, 0o700);
await writeFile(lockFile, `${process.pid}\n`);
process.on("exit", () => rmSync(lockFile, { force: true }));

const owner = cleanupOnly ? "" : await github.currentUser();
const contractTemplate = await readFile(
	join(import.meta.dir, "contract.md"),
	"utf8",
);
const fillContract = (issue: number) =>
	contractTemplate
		.replaceAll("{{issue}}", String(issue))
		.replaceAll("{{owner}}", owner)
		.replaceAll("{{plan}}", planPath(issue));

if (!cleanupOnly) {
	const created = await github.ensureLabels();
	if (created.length > 0) say(`Created labels: ${created.join(", ")}`);
}

const save = () => saveState(state);

let queue = Promise.resolve();
/** Runs one state change at a time; never nest calls. */
const serial = <T>(action: () => Promise<T>) => {
	const result = queue.then(action);
	queue = result.then(
		() => undefined,
		() => undefined,
	);
	return result;
};

const live = new Map<number, Promise<void>>();
const controllers = new Map<number, AbortController>();
let stopping = false;

const stopSession = (issue: number, reason = "the ticket is done") => {
	const controller = controllers.get(issue);
	if (!controller || controller.signal.aborted) return;
	controller.abort();
	say(
		`#${issue} stop the ${state.tickets[issue]?.session?.step ?? ""} session: ${reason}`,
	);
};

let pendingWake = false;
let wakeUp: (() => void) | undefined;
const wake = () => {
	if (wakeUp) wakeUp();
	else pendingWake = true;
};
const sleep = (ms: number) =>
	new Promise<void>((resolve) => {
		if (pendingWake) {
			pendingWake = false;
			resolve();
			return;
		}
		const timer = setTimeout(done, ms);
		function done() {
			clearTimeout(timer);
			wakeUp = undefined;
			resolve();
		}
		wakeUp = done;
	});

const slotScript = join(import.meta.dir, "slot.ts");
const slotCommand = (
	command: string,
	slot: number,
	issue: number,
	extra: string[] = [],
) =>
	exec(
		["bun", "run", slotScript, command, String(slot), ...extra],
		repoRoot,
		join(ticketRunsDir(issue), `${stamp()}-slot-${command}.log`),
	);

const releaseSlot = async (issue: number, slot: number) => {
	const leased = state.slots.some(
		(lease) => lease.slot === slot && lease.issue === issue,
	);
	if (!leased) return;
	try {
		await slotCommand("down", slot, issue);
	} catch (error) {
		say(
			`#${issue} slot:down ${slot} failed, freeing the slot anyway: ${message(error)}`,
		);
	}
	state.slots = state.slots.filter((lease) => lease.slot !== slot);
	await save();
};

const writeTransition = async (issue: number, t: Transition) => {
	const entry = ticketState(state, issue);
	const worktree = entry.worktree ?? "";
	if (t.pr) {
		if (!entry.branch) throw new Error("the ticket has no branch");
		await exec(pushCommand(entry.branch), worktree);
		const url = await github.createPr({
			branch: entry.branch,
			title: t.pr.title,
			body: t.pr.body,
			labels: [label.humanReview],
		});
		const number = url.match(/\/pull\/(\d+)/)?.[1];
		if (number) entry.pr = Number(number);
		await save();
		say(`#${issue} opened ${url}`);
	}
	if (t.comment) {
		const urls: Record<string, string> = {};
		for (const screenshot of t.comment.screenshots) {
			urls[basename(screenshot)] = await github.uploadScreenshot(
				issue,
				worktree,
				screenshot,
			);
		}
		await github.postComment(issue, replaceScreenshots(t.comment.body, urls));
	}
	if (t.label) {
		const { labels } = await github.getIssue(issue);
		await github.changeLabels(issue, labelChange(labels, t.label));
	}
};

const finishStep = async (
	issue: number,
	step: Step,
	slot: number,
	result: StepResult,
	logPath: string,
) => {
	const entry = ticketState(state, issue);
	const planBefore = entry.session?.planBefore;
	const planAfter =
		step === "plan" || step === "phase"
			? await readPlan(entry.worktree, issue)
			: undefined;
	let outcome = transition({
		issue,
		step,
		result,
		logPath,
		...(planBefore === undefined ? {} : { planBefore }),
		...(planAfter === undefined ? {} : { planAfter }),
	});
	try {
		// A plan left by the questions step would make the runner skip planning.
		if (
			entry.worktree &&
			entry.session?.step === "questions" &&
			entry.session.planBefore === undefined
		) {
			await discardPlan(entry.worktree, issue);
		}
		await writeTransition(issue, outcome);
	} catch (error) {
		outcome = transition({
			issue,
			step,
			result: {
				status: "failed",
				summary: `the runner couldn't apply the ${outcome.outcome} outcome: ${message(error)}`,
			},
			logPath,
		});
		await writeTransition(issue, outcome).catch((inner) =>
			say(`#${issue} couldn't be marked failed on GitHub: ${message(inner)}`),
		);
	}
	entry.session = undefined;
	await save();
	if (outcome.slot === "free") await releaseSlot(issue, slot);
	say(outcome.line);
};

const sessionEnded = async (issue: number, run: SessionRun) => {
	const entry = ticketState(state, issue);
	const session = entry.session;
	if (!session) return;
	session.activeMs += run.durationMs;
	await save();
	if (run.aborted || stopping) return;

	const outcome: SessionOutcome = run.timedOut
		? { kind: "failed", summary: "the step ran over 3 hours" }
		: parseSession(parseLines(run.output), session.step);

	if (outcome.kind === "usage-limit") {
		const resetsAt = outcome.resetsAt
			? outcome.resetsAt * 1000
			: Date.now() + unknownResetMs;
		state.pausedUntil = Math.max(
			state.pausedUntil ?? 0,
			resetsAt + resetMarginMs,
		);
		state.pausedAccount = await currentAccount();
		await save();
		say(
			`#${issue} ${session.step} stopped at a usage limit; no new sessions until ${time(state.pausedUntil)}`,
		);
		return;
	}

	await slotCommand("stop", session.slot, issue).catch((error) =>
		say(
			`#${issue} couldn't stop slot ${session.slot}'s servers: ${message(error)}`,
		),
	);
	const result: StepResult =
		outcome.kind === "result"
			? outcome.result
			: {
					status: "failed",
					summary:
						outcome.kind === "failed"
							? outcome.summary
							: `claude exited with code ${run.exitCode} without a result`,
				};
	await finishStep(issue, session.step, session.slot, result, session.log);
};

const launch = (issue: number) => {
	const controller = new AbortController();
	controllers.set(issue, controller);
	const runStep = async () => {
		const prepared = await serial(async () => {
			const entry = ticketState(state, issue);
			const session = entry.session;
			if (!session || !entry.worktree || stopping) return undefined;
			const resume = session.started;
			const logPath = join(
				ticketRunsDir(issue),
				`${stamp()}-${session.step}${resume ? "-resume" : ""}.jsonl`,
			);
			session.log = logPath;
			session.started = true;
			await save();
			return {
				worktree: entry.worktree,
				logPath,
				timeoutMs: stepLimitMs - session.activeMs,
				args: sessionArgs({
					prompt: prompts[session.step](issue),
					step: session.step,
					contract: fillContract(issue),
					sessionId: session.id,
					resume,
				}),
			};
		});
		if (!prepared) return;
		const run = await runSession({
			args: prepared.args,
			cwd: prepared.worktree,
			logPath: prepared.logPath,
			timeoutMs: prepared.timeoutMs,
			signal: controller.signal,
		});
		await serial(() => sessionEnded(issue, run));
	};

	live.set(
		issue,
		runStep()
			.catch((error) => say(`#${issue} runner error: ${message(error)}`))
			.finally(() => {
				live.delete(issue);
				if (controllers.get(issue) === controller) controllers.delete(issue);
				wake();
			}),
	);
};

const startStep = async (
	ticket: Ticket,
	{ slot, step }: { slot: number; step: Step },
) => {
	const issue = ticket.number;
	const entry = ticketState(state, issue);
	try {
		if (!entry.worktree) {
			const worktree = await createWorktree({
				issue,
				title: ticket.title,
				base,
			});
			Object.assign(entry, {
				worktree: worktree.path,
				branch: worktree.branch,
				base,
				...(worktree.created ? {} : { adopted: true }),
			});
			await save();
		}
		if (
			!state.slots.some((lease) => lease.slot === slot && lease.issue === issue)
		) {
			state.slots.push({ slot, issue });
			await save();
			await slotCommand("up", slot, issue, [entry.worktree ?? ""]);
		}
		await github.changeLabels(
			issue,
			labelChange(ticket.labels, stepLabel[step]),
		);
		entry.session = {
			id: randomUUID(),
			step,
			slot,
			log: "",
			activeMs: 0,
			started: false,
			planBefore:
				step === "phase" || step === "questions"
					? await readPlan(entry.worktree, issue)
					: undefined,
		};
		await save();
		launch(issue);
	} catch (error) {
		say(`#${issue} couldn't start ${step}: ${message(error)}`);
		await finishStep(
			issue,
			step,
			slot,
			{
				status: "failed",
				summary: `the runner couldn't start the step: ${message(error)}`,
			},
			ticketRunsDir(issue),
		);
	}
};

const shown = new Map<number, string>();
const show = (issue: number, title: string, text: string) => {
	if (shown.get(issue) === text) return;
	shown.set(issue, text);
	say(`#${issue} ${text}${title ? `  (${title})` : ""}`);
};

const closeBrowsers = (worktree: string) =>
	exec(["bunx", "playwright-cli", "close-all"], worktree).catch((error) =>
		say(`Couldn't close the browsers of ${worktree}: ${message(error)}`),
	);

const reported = new Set<string>();
let kept: Kept[] = [];
const sweep = async (tickets: Ticket[]) => {
	const planned = planCleanup(
		await cleanupFacts(tickets, new Set(live.keys())),
	);
	await applyCleanup(planned.actions, {
		github,
		state,
		save,
		releaseSlot,
		stopSession,
		closeBrowsers,
		protectedBranches,
		say,
	});
	kept = planned.kept;
	for (const { issue, text } of kept) {
		const line = `#${issue} kept ${text}`;
		if (reported.has(line)) continue;
		reported.add(line);
		say(line);
	}
};

const tick = async () => {
	const tickets = await loadTickets();
	const now = Date.now();
	const ended = pauseEnd(
		state,
		now,
		state.pausedAccount && now < (state.pausedUntil ?? 0)
			? await currentAccount()
			: undefined,
	);
	if (ended) {
		state.pausedUntil = undefined;
		state.pausedAccount = undefined;
		await save();
		say(
			ended === "reset"
				? "The usage limit has reset; resuming"
				: "Claude is logged in to another account; resuming",
		);
	}

	const plan = tickPlan({ tickets, state, live: new Set(live.keys()), now });
	for (const issue of plan.abandon) {
		const session = state.tickets[issue]?.session;
		if (!session) continue;
		ticketState(state, issue).session = undefined;
		say(
			`#${issue} drop the stopped ${session.step} session: the ticket stopped`,
		);
	}
	if (plan.abandon.length > 0) await save();
	for (const issue of plan.resume) {
		say(`#${issue} resume the ${state.tickets[issue]?.session?.step} session`);
		launch(issue);
	}

	const byNumber = new Map(tickets.map((ticket) => [ticket.number, ticket]));
	for (const { issue, title, decision } of plan.decision.tickets) {
		if (decision.kind !== "running" && decision.kind !== "stop") {
			show(issue, title, describe(decision));
		}
		if (decision.kind === "stop") {
			stopSession(issue, `the issue is ${decision.reason}`);
		} else if (decision.kind === "release") {
			await releaseSlot(issue, decision.slot);
			// The next tick decides on the freed slot without waiting for the poll
			wake();
		} else if (decision.kind === "start") {
			const ticket = byNumber.get(issue);
			if (ticket) await startStep(ticket, decision);
		}
	}
	await sweep(tickets);
	return plan.decision.exit && live.size === 0;
};

const stop = () => {
	if (stopping) {
		console.log("Quitting now.");
		process.exit(130);
	}
	stopping = true;
	say(
		"Stopping the running sessions. Labels are kept, so the next start resumes. Ctrl+C again to quit at once.",
	);
	for (const controller of controllers.values()) controller.abort();
	wake();
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

if (cleanupOnly) {
	await serial(() => sweep([]));
	say(kept.length > 0 ? "Cleanup done; the rest is kept." : "Cleanup done.");
	process.exit(0);
}

say(`Agent runner for #${parent}, branching from ${base}`);
while (!stopping) {
	let done = false;
	try {
		done = await serial(tick);
	} catch (error) {
		say(`This tick failed, retrying in a minute: ${message(error)}`);
	}
	if (done) break;
	await sleep(pollMs);
}

if (stopping) {
	await Promise.allSettled(live.values());
	await serial(async () => {
		for (const [key, entry] of Object.entries(state.tickets)) {
			if (!entry.session) continue;
			await slotCommand("stop", entry.session.slot, Number(key)).catch(
				(error) => say(`#${key} couldn't stop its slot: ${message(error)}`),
			);
		}
	});
	say("Stopped.");
} else {
	if (kept.length > 0) {
		say("Kept:");
		for (const { issue, text } of kept) console.log(`  #${issue} ${text}`);
	}
	say("Nothing left to do.");
}
process.exit(0);
