import { readdir, readFile, realpath, rm, stat } from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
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

export const discardPlan = (worktree: string, issue: number) =>
	rm(join(worktree, planPath(issue)), { force: true });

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

/** The worktrees `git worktree list` knows, with the branch each has checked out. */
export const worktreeList = async () => {
	const entries: { path: string; branch?: string }[] = [];
	for (const line of (await git(["worktree", "list", "--porcelain"])).split(
		"\n",
	)) {
		if (line.startsWith("worktree ")) {
			entries.push({ path: line.slice("worktree ".length) });
		} else if (line.startsWith("branch refs/heads/")) {
			const last = entries.at(-1);
			if (last) last.branch = line.slice("branch refs/heads/".length);
		}
	}
	return entries;
};

export const listWorktrees = async () =>
	(await worktreeList()).map((entry) => entry.path);

/** The path git would list for `path`, which may no longer exist. */
export const canonicalPath = async (path: string) =>
	realpath(path).catch(async () =>
		join(
			await realpath(dirname(path)).catch(() => dirname(path)),
			basename(path),
		),
	);

export const pathExists = (path: string) =>
	stat(path).then(
		() => true,
		() => false,
	);

export const worktreeStatus = async (path: string) =>
	(await pathExists(path)) ? git(["status", "--porcelain"], path) : "";

export const removeWorktree = async (path: string) => {
	const target = await canonicalPath(path);
	const refusal = removalRefusal({
		path: target,
		mainCheckout: await realpath(repoRoot),
		root: await realpath(worktreesRoot),
		registered: await listWorktrees(),
		status: await worktreeStatus(target),
	});
	if (refusal) throw new Error(`Not removing ${target}: ${refusal}`);
	// A worktree whose folder is gone is removed from git's list without a check
	await git(["worktree", "remove", target]);
};

export const branchTip = (branch: string) =>
	git([
		"rev-parse",
		"--verify",
		"--quiet",
		`refs/heads/${branch}^{commit}`,
	]).catch(() => undefined);

export const currentBranch = (cwd = repoRoot) =>
	git(["branch", "--show-current"], cwd);

export const fetchMaster = () => git(["fetch", "origin", "master"]);

/** Commits on `branch` that none of `bases` has; bases that don't exist are skipped. */
export const commitsBeyond = async (branch: string, bases: string[]) => {
	const known: string[] = [];
	for (const base of bases) {
		const sha = await git([
			"rev-parse",
			"--verify",
			"--quiet",
			`${base}^{commit}`,
		]).catch(() => undefined);
		if (sha) known.push(sha);
	}
	return Number(
		await git([
			"rev-list",
			"--count",
			`refs/heads/${branch}`,
			"--not",
			...known,
		]),
	);
};

/** Deletes the local branch only while its tip is `tip`. */
export const deleteLocalBranch = (branch: string, tip: string) =>
	git(["update-ref", "-d", `refs/heads/${branch}`, tip]);
