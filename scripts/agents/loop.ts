import { decide, stopReason, type Ticket } from "./decide";
import type { RunnerState } from "./state";

export const isPaused = (state: RunnerState, now: number) =>
	state.pausedUntil !== undefined && now < state.pausedUntil;

/** Why a usage-limit pause is over, if it is. `account` is the one logged in now. */
export const pauseEnd = (
	state: RunnerState,
	now: number,
	account: string | undefined,
) => {
	if (state.pausedUntil === undefined) return undefined;
	if (now >= state.pausedUntil) return "reset";
	if (account && state.pausedAccount && account !== state.pausedAccount) {
		return "account";
	}
	return undefined;
};

/**
 * A recorded session with no live process was stopped by Ctrl+C or a usage
 * limit. It is resumed unless its ticket has since stopped, in which case it
 * is abandoned and its lease left idle for `decide` to release.
 */
export const tickPlan = ({
	tickets,
	state,
	live,
	now,
}: {
	tickets: Ticket[];
	state: RunnerState;
	/** Issues whose session process is running. */
	live: ReadonlySet<number>;
	now: number;
}) => {
	const paused = isPaused(state, now);
	const byNumber = new Map(tickets.map((ticket) => [ticket.number, ticket]));
	const resume: number[] = [];
	const abandon: number[] = [];

	for (const [key, entry] of Object.entries(state.tickets)) {
		const issue = Number(key);
		if (!entry.session || live.has(issue)) continue;
		const ticket = byNumber.get(issue);
		if (!ticket || stopReason(ticket)) abandon.push(issue);
		else if (!paused) resume.push(issue);
	}

	const leases = state.slots.map(({ slot, issue }) => ({
		slot,
		issue,
		busy: Boolean(state.tickets[issue]?.session) && !abandon.includes(issue),
	}));

	return {
		paused,
		resume,
		abandon,
		decision: decide({ tickets, leases, paused }),
	};
};
