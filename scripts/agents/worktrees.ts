import { readdir, readFile, realpath } from "node:fs/promises";
import { join, relative, resolve, sep } from "node:path";
import { planPath } from "./plan";

export const repoRoot = resolve(import.meta.dir, "../..");
export const worktreesRoot = resolve(repoRoot, "../Sinwy-worktrees");
export const defaultBase = "origin/master";

export const findWorktree = async (issue: number) => {
	const entries = await readdir(worktreesRoot).catch(() => [] as string[]);
	const name = entries.find((entry) => entry.startsWith(`${issue}-`));
	return name ? join(worktreesRoot, name) : undefined;
};

export const readPlan = async (worktree: string | undefined, issue: number) =>
	worktree
		? readFile(join(worktree, planPath(issue)), "utf8").catch(() => undefined)
		: undefined;

export const branchName = (issue: number, title: string) => {
	const slug = title
		.toLowerCase()
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/[^a-z0-9]+/g, "-")
		.slice(0, 40)
		.replace(/^-+|-+$/g, "");
	return slug ? `${issue}-${slug}` : String(issue);
};

const git = async (args: string[], cwd = repoRoot) => {
	const proc = Bun.spawn(["git", ...args], {
		cwd,
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	if (code !== 0) {
		throw new Error(`git ${args.join(" ")} failed: ${stderr.trim()}`);
	}
	return stdout.trim();
};

const branchExists = (branch: string) =>
	git(["show-ref", "--verify", "--quiet", `refs/heads/${branch}`]).then(
		() => true,
		() => false,
	);

export const createWorktree = async ({
	issue,
	title,
	base,
}: {
	issue: number;
	title: string;
	base: string;
}) => {
	const existing = await findWorktree(issue);
	if (existing) {
		return {
			path: existing,
			branch: await git(["branch", "--show-current"], existing),
			created: false,
		};
	}

	const branch = branchName(issue, title);
	const path = join(worktreesRoot, branch);
	if (await branchExists(branch)) {
		await git(["worktree", "add", path, branch]);
	} else {
		if (base === defaultBase) await git(["fetch", "origin", "master"]);
		await git(["worktree", "add", "--no-track", "-b", branch, path, base]);
	}
	return { path, branch, created: true };
};

/** Why a worktree must not be removed, or undefined when it may be. */
export const removalRefusal = ({
	path,
	mainCheckout,
	root,
	registered,
	status,
}: {
	path: string;
	mainCheckout: string;
	root: string;
	/** The paths `git worktree list` knows. */
	registered: string[];
	/** `git status --porcelain` output of the worktree. */
	status: string;
}) => {
	const target = resolve(path);
	if (target === resolve(mainCheckout)) return "it is the main checkout";
	const inside = relative(resolve(root), target);
	if (!inside || inside.startsWith("..") || inside.includes(sep)) {
		return `it is not directly in ${root}`;
	}
	if (!registered.map((p) => resolve(p)).includes(target)) {
		return "it is not a worktree of this repository";
	}
	if (status.trim()) return "it has uncommitted changes";
	return undefined;
};

export const listWorktrees = async () =>
	(await git(["worktree", "list", "--porcelain"]))
		.split("\n")
		.filter((line) => line.startsWith("worktree "))
		.map((line) => line.slice("worktree ".length));

export const removeWorktree = async (path: string) => {
	const target = await realpath(path);
	const refusal = removalRefusal({
		path: target,
		mainCheckout: await realpath(repoRoot),
		root: await realpath(worktreesRoot),
		registered: await listWorktrees(),
		status: await git(["status", "--porcelain"], target),
	});
	if (refusal) throw new Error(`Not removing ${target}: ${refusal}`);
	await git(["worktree", "remove", target]);
};
