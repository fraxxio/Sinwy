import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { planPath } from "./plan";

export const repoRoot = resolve(import.meta.dir, "../..");
export const worktreesRoot = resolve(repoRoot, "../Sinwy-worktrees");

export const findWorktree = async (issue: number) => {
	const entries = await readdir(worktreesRoot).catch(() => [] as string[]);
	const name = entries.find((entry) => entry.startsWith(`${issue}-`));
	return name ? join(worktreesRoot, name) : undefined;
};

export const readPlan = async (worktree: string | undefined, issue: number) =>
	worktree
		? readFile(join(worktree, planPath(issue)), "utf8").catch(() => undefined)
		: undefined;
