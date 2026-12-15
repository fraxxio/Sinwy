import { type Decision, decide, type TicketDecision } from "./decide";
import { createGithub } from "./github";
import { findWorktree, readPlan } from "./worktrees";

const describe = (decision: TicketDecision) => {
	switch (decision.kind) {
		case "ignore":
		case "finished":
			return `skip (${decision.reason})`;
		case "wait":
			return `wait: ${decision.reason}`;
		case "running":
			return `running in slot ${decision.slot}`;
		case "start":
			return `${decision.resumed ? "resume" : "start"} ${decision.step} in slot ${decision.slot}`;
		case "release":
			return `free slot ${decision.slot}: ${decision.reason}`;
	}
};

const print = (decision: Decision) => {
	for (const { issue, title, decision: d } of decision.tickets) {
		console.log(`#${issue} ${describe(d)}  (${title})`);
	}
	if (decision.exit) console.log("Nothing left to do.");
};

const args = process.argv.slice(2);
const parent = Number(args.find((arg) => /^\d+$/.test(arg)));
const dryRun = args.includes("--dry-run");

if (!parent) {
	console.error("Usage: bun run agents <parent issue> [--dry-run]");
	process.exit(1);
}
if (!dryRun) {
	console.error("Only --dry-run is implemented so far.");
	process.exit(1);
}

const github = createGithub();
const tickets = await Promise.all(
	(await github.listTickets(parent)).map(async (ticket) => ({
		...ticket,
		plan: await readPlan(await findWorktree(ticket.number), ticket.number),
	})),
);
print(decide({ tickets, leases: [], paused: false }));
