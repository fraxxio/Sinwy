import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";
import { steps } from "./result";
import { repoRoot } from "./worktrees";

export const runsDir = join(repoRoot, ".agent-runs");
const stateFile = join(runsDir, "state.json");

const sessionSchema = z.object({
	id: z.string(),
	step: z.enum(steps),
	slot: z.number(),
	log: z.string(),
	/** Time spent running so far, over all of this step's processes. */
	activeMs: z.number(),
	/** The plan file when the step started, for the phase transition. */
	planBefore: z.string().optional(),
	/** Set once the first process has started, so a restart resumes rather than starts over. */
	started: z.boolean(),
});

const ticketSchema = z.object({
	worktree: z.string().optional(),
	branch: z.string().optional(),
	base: z.string().optional(),
	/** The worktree already existed when the runner first needed it. */
	adopted: z.boolean().optional(),
	pr: z.number().optional(),
	session: sessionSchema.optional(),
});

const stateSchema = z.object({
	tickets: z.record(z.string(), ticketSchema),
	slots: z.array(z.object({ slot: z.number(), issue: z.number() })),
	pausedUntil: z.number().optional(),
	/** The account that hit the usage limit; logging in to another one ends the pause. */
	pausedAccount: z.string().optional(),
});

export type Session = z.infer<typeof sessionSchema>;
export type TicketState = z.infer<typeof ticketSchema>;
export type RunnerState = z.infer<typeof stateSchema>;

export const emptyState = (): RunnerState => ({ tickets: {}, slots: [] });

export const loadState = async (): Promise<RunnerState> => {
	const text = await readFile(stateFile, "utf8").catch(() => undefined);
	return text === undefined
		? emptyState()
		: stateSchema.parse(JSON.parse(text));
};

export const saveState = async (state: RunnerState) => {
	await mkdir(dirname(stateFile), { recursive: true });
	const temporary = `${stateFile}.tmp`;
	await writeFile(temporary, `${JSON.stringify(state, null, "\t")}\n`);
	await rename(temporary, stateFile);
};

export const ticketState = (state: RunnerState, issue: number) => {
	state.tickets[issue] ??= {};
	return state.tickets[issue];
};

export const ticketRunsDir = (issue: number) => join(runsDir, String(issue));
