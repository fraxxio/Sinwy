import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const slotNumbers = [1, 2, 3] as const;

export const parseSlot = (value: string | undefined) => {
	const slot = Number(value);
	if (
		!/^\d+$/.test(value ?? "") ||
		!slotNumbers.some((number) => number === slot)
	) {
		throw new Error(
			`Slot must be one of ${slotNumbers.join(", ")} (slot 0 is the main stack), got "${value}"`,
		);
	}
	return slot;
};

export const slotDatabase = (slot: number) =>
	`sinwy_slot${parseSlot(String(slot))}`;

export const assertSlotDatabase = (slot: number, name: string) => {
	if (name !== slotDatabase(slot)) {
		throw new Error(
			`Refusing to reset database "${name}": slot ${slot} only owns "${slotDatabase(slot)}"`,
		);
	}
};

export const slotConfig = (slot: number, home = homedir()) => {
	const database = slotDatabase(slot);
	const webPort = 3000 + 100 * slot;
	const backendPort = webPort + 1;
	const webUrl = `http://localhost:${webPort}`;
	const configDir = join(home, ".config", "sinwy", `slot${slot}`);
	const browserSession = `slot${slot}`;

	return {
		slot,
		webPort,
		backendPort,
		database,
		browserSession,
		leaseFile: join(configDir, "lease"),
		env: {
			SINWY_SLOT: String(slot),
			WEB_PORT: String(webPort),
			PORT: String(backendPort),
			WEB_URL: webUrl,
			WEB_APP_URL: webUrl,
			BETTER_AUTH_URL: webUrl,
			BACKEND_URL: `http://localhost:${backendPort}`,
			POSTGRES_DB: database,
			POSTGRES_TEST_DB: `${database}_test`,
			PGSERVICEFILE: join(configDir, "pg_service.conf"),
			PLAYWRIGHT_CLI_SESSION: browserSession,
			STORAGE_LOCAL_DIR: ".storage",
			EMAIL_OUTBOX_DIR: ".emails",
			SEED_EMAIL_BASE: "seed@seed-scenario.test",
		},
	};
};

type WorktreeFacts = {
	path: string;
	toplevel: string;
	commonDir: string;
	repoCommonDir: string;
};

// returns the main checkout, whose files the worktree links to
export const checkWorktree = ({
	path,
	toplevel,
	commonDir,
	repoCommonDir,
}: WorktreeFacts) => {
	const mainCheckout = dirname(resolve(commonDir));
	if (resolve(commonDir) !== resolve(repoCommonDir)) {
		throw new Error(`${path} is not a worktree of this repository`);
	}
	if (resolve(toplevel) !== resolve(path)) {
		throw new Error(`${path} is not the root of a worktree`);
	}
	if (resolve(path) === mainCheckout) {
		throw new Error("Refusing to use the main checkout as a slot worktree");
	}
	return mainCheckout;
};

// `ss -ltnpH` lines: state, recv-q, send-q, local address, peer address, users
export const listenerPids = (ssOutput: string, ports: number[]) => {
	const pids = new Set<number>();
	for (const line of ssOutput.split("\n")) {
		const localAddress = line.trim().split(/\s+/)[3];
		const port = Number(localAddress?.slice(localAddress.lastIndexOf(":") + 1));
		if (!ports.includes(port)) continue;
		for (const [, pid] of line.matchAll(/pid=(\d+)/g)) {
			pids.add(Number(pid));
		}
	}
	return [...pids];
};

/** Whether a process working in `cwd` belongs to one of the worktrees, so a slot may stop it. */
export const insideWorktree = (cwd: string, worktrees: string[]) =>
	worktrees.some((root) => cwd === root || cwd.startsWith(`${root}/`));

export const withSlotEnv = (
	settingsJson: string,
	env: Record<string, string>,
) => {
	const settings = settingsJson.trim() ? JSON.parse(settingsJson) : {};
	return `${JSON.stringify(
		{ ...settings, env: { ...settings.env, ...env } },
		null,
		"\t",
	)}\n`;
};
