import {
	lstat,
	mkdir,
	readFile,
	readlink,
	realpath,
	rm,
	symlink,
	unlink,
	writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import {
	checkWorktree,
	insideWorktree,
	listenerPids,
	parseSlot,
	slotConfig,
	withSlotEnv,
} from "./slots";

type Slot = ReturnType<typeof slotConfig>;

const repoRoot = resolve(import.meta.dir, "../..");
// db:agent:setup rewrites ~/.pgpass, so two slot:up runs must not overlap
const lockFile = join(homedir(), ".config", "sinwy", "slot-up.lock");
const linkedEnvFiles = ["Sinwy.Backend/.env", "Sinwy.WebFrontend/.env.local"];

const output = (cmd: string[]) => {
	const result = Bun.spawnSync(cmd, { stderr: "pipe" });
	if (result.exitCode !== 0) {
		throw new Error(`${cmd.join(" ")} failed: ${result.stderr.toString()}`);
	}
	return result.stdout.toString().trim();
};

const run = async (cmd: string[], cwd: string, env: Record<string, string>) => {
	console.log(`$ ${cmd.join(" ")}`);
	const proc = Bun.spawn(cmd, {
		cwd,
		env: { ...process.env, ...env },
		stdout: "inherit",
		stderr: "inherit",
	});
	const code = await proc.exited;
	if (code !== 0) throw new Error(`${cmd.join(" ")} exited with ${code}`);
};

const isAlive = (pid: number) => {
	try {
		process.kill(pid, 0);
		return true;
	} catch {
		return false;
	}
};

const signal = (pids: number[], name: NodeJS.Signals) => {
	for (const pid of pids) {
		try {
			process.kill(pid, name);
		} catch {}
	}
};

/** Worktrees of this repository other than the main checkout. */
const slotWorktrees = async () => {
	const main = await realpath(repoRoot);
	return output(["git", "-C", repoRoot, "worktree", "list", "--porcelain"])
		.split("\n")
		.filter((line) => line.startsWith("worktree "))
		.map((line) => line.slice("worktree ".length))
		.filter((path) => path !== main);
};

const stopListeners = async ({ webPort, backendPort }: Slot) => {
	const ports = [webPort, backendPort];
	const worktrees = await slotWorktrees();
	const listeners = async () => {
		const pids = listenerPids(output(["ss", "-ltnpH"]), ports).filter(
			(pid) => pid !== process.pid,
		);
		for (const pid of pids) {
			const cwd = await readlink(`/proc/${pid}/cwd`).catch(() => "unknown");
			if (!insideWorktree(cwd, worktrees)) {
				throw new Error(
					`Pid ${pid} on ports ${ports.join(", ")} runs in ${cwd}, not in a worktree of this repository; stop it yourself`,
				);
			}
		}
		return pids;
	};

	for (const [name, waitMs] of [
		["SIGTERM", 10_000],
		["SIGKILL", 3_000],
	] as const) {
		const pids = await listeners();
		if (pids.length === 0) return;
		console.log(`Stopping ${pids.join(", ")} on ports ${ports.join(", ")}`);
		signal(pids, name);
		const deadline = Date.now() + waitMs;
		while ((await listeners()).length > 0 && Date.now() < deadline) {
			await Bun.sleep(200);
		}
	}
	if ((await listeners()).length > 0) {
		throw new Error(`Ports ${ports.join(", ")} are still in use`);
	}
};

const withLock = async (action: () => Promise<void>) => {
	await mkdir(dirname(lockFile), { recursive: true });
	try {
		await writeFile(lockFile, String(process.pid), { flag: "wx" });
	} catch {
		const holder = Number(await readFile(lockFile, "utf8").catch(() => ""));
		if (holder && isAlive(holder)) {
			throw new Error(`Another slot:up (pid ${holder}) is running`);
		}
		await writeFile(lockFile, String(process.pid));
	}
	try {
		await action();
	} finally {
		await rm(lockFile, { force: true });
	}
};

const worktreeOf = async (worktreeArg: string) => {
	const path = await realpath(worktreeArg);
	const git = (...args: string[]) => output(["git", "-C", path, ...args]);
	const mainCheckout = checkWorktree({
		path,
		toplevel: git("rev-parse", "--show-toplevel"),
		commonDir: git("rev-parse", "--path-format=absolute", "--git-common-dir"),
		repoCommonDir: output([
			"git",
			"-C",
			repoRoot,
			"rev-parse",
			"--path-format=absolute",
			"--git-common-dir",
		]),
	});
	return { path, mainCheckout };
};

const linkFromMain = async (
	mainCheckout: string,
	worktree: string,
	file: string,
) => {
	const target = join(mainCheckout, file);
	const link = join(worktree, file);
	await lstat(target).catch(() => {
		throw new Error(`${target} is missing`);
	});
	const existing = await lstat(link).catch(() => undefined);
	if (existing && !existing.isSymbolicLink()) {
		throw new Error(
			`${link} is a real file; remove it so the slot can link ${target}`,
		);
	}
	if (existing) await unlink(link);
	await symlink(target, link);
};

const writeSettings = async (worktree: string, env: Record<string, string>) => {
	const settingsFile = join(worktree, ".claude", "settings.local.json");
	await mkdir(dirname(settingsFile), { recursive: true });
	const existing = await readFile(settingsFile, "utf8").catch(() => "");
	await writeFile(settingsFile, withSlotEnv(existing, env));
};

const readLease = (slot: Slot) =>
	readFile(slot.leaseFile, "utf8")
		.then((path) => path.trim())
		.catch(() => undefined);

const up = async (slot: Slot, worktreeArg: string) => {
	const { path, mainCheckout } = await worktreeOf(worktreeArg);
	const previous = await readLease(slot);
	if (previous && previous !== path) {
		console.log(`Slot ${slot.slot} was leased to ${previous}; taking it over`);
	}

	await withLock(async () => {
		await stopListeners(slot);
		await run(
			["bun", "run", "scripts/slotDb.ts"],
			join(repoRoot, "Sinwy.Backend"),
			slot.env,
		);
		for (const file of linkedEnvFiles) {
			await linkFromMain(mainCheckout, path, file);
		}
		await run(["bun", "install", "--frozen-lockfile"], path, slot.env);
		await run(["bun", "run", "db:migrate"], path, slot.env);
		await run(["bun", "run", "db:agent:setup"], path, slot.env);
		await writeSettings(path, slot.env);
		await mkdir(dirname(slot.leaseFile), { recursive: true });
		await writeFile(slot.leaseFile, `${path}\n`);
	});

	console.log(
		`Slot ${slot.slot} is up for ${path}: web ${slot.env.WEB_URL}, backend ${slot.env.BACKEND_URL}, database ${slot.database}`,
	);
};

/** Stops the slot's servers and browser and keeps the lease. */
const stop = async (slot: Slot) => {
	await stopListeners(slot);
	const worktree = await readLease(slot);
	// playwright-cli keeps sessions per workspace, so close it from the worktree
	await run(
		["bunx", "playwright-cli", `-s=${slot.browserSession}`, "close"],
		worktree && (await lstat(worktree).catch(() => undefined))
			? worktree
			: repoRoot,
		{},
	);
};

const down = async (slot: Slot) => {
	await stop(slot);
	await rm(slot.leaseFile, { force: true });
	console.log(`Slot ${slot.slot} is down; ${slot.database} is kept`);
};

const usage =
	"Usage: bun run slot:up <1-3> <worktree> | bun run slot:down <1-3> | bun run scripts/agents/slot.ts stop <1-3>";

if (import.meta.main) {
	const [command, slotArg, worktreeArg] = process.argv.slice(2);
	try {
		const slot = slotConfig(parseSlot(slotArg));
		if (command === "up" && worktreeArg) {
			await up(slot, worktreeArg);
		} else if (command === "down") {
			await down(slot);
		} else if (command === "stop") {
			await stop(slot);
		} else {
			throw new Error(usage);
		}
	} catch (error) {
		console.error(error instanceof Error ? error.message : error);
		process.exit(1);
	}
}
