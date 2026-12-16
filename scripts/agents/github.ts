import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, join } from "node:path";
import { z } from "zod";
import { type Label, labelDefinitions, type Ticket } from "./decide";

export class GhError extends Error {
	constructor(
		message: string,
		readonly status: number | undefined,
	) {
		super(message);
	}
}

export type Gh = (args: string[], input?: string) => Promise<string>;

export const ghCli: Gh = async (args, input) => {
	const proc = Bun.spawn(["gh", ...args], {
		stdin: input === undefined ? "ignore" : new Blob([input]),
		stdout: "pipe",
		stderr: "pipe",
	});
	const [stdout, stderr, code] = await Promise.all([
		new Response(proc.stdout).text(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	if (code !== 0) {
		const status = stderr.match(/\(HTTP (\d{3})\)/)?.[1];
		throw new GhError(
			`gh ${args.slice(0, 3).join(" ")} failed: ${stderr.trim()}`,
			status ? Number(status) : undefined,
		);
	}
	return stdout;
};

/** Pushes with gh's token: git's own credential helper may be empty or expired, and nobody can answer a prompt. */
export const pushCommand = (branch: string) => [
	"env",
	"GIT_TERMINAL_PROMPT=0",
	"git",
	"-c",
	"credential.helper=",
	"-c",
	"credential.helper=!gh auth git-credential",
	"push",
	"-u",
	"origin",
	branch,
];

const assetsBranch = "agent-assets";
const repo = "repos/{owner}/{repo}";

const issueSchema = z.object({
	number: z.number(),
	title: z.string(),
	state: z.enum(["open", "closed"]),
	labels: z.array(z.object({ name: z.string() })),
	issue_dependencies_summary: z
		.object({ total_blocked_by: z.number() })
		.optional(),
});

const prSchema = z.object({
	number: z.number(),
	state: z.enum(["open", "closed"]),
	merged: z.boolean(),
	head: z.object({ sha: z.string() }),
});

export type PrFacts = {
	number: number;
	state: "open" | "closed";
	merged: boolean;
	headSha: string;
};

const refSchema = z.object({ object: z.object({ sha: z.string() }) });

const lines = (output: string) =>
	output
		.split("\n")
		.filter((line) => line.trim())
		.map((line) => JSON.parse(line) as unknown);

const pngSignature = Buffer.from([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);
const maxScreenshotBytes = 10 * 1024 * 1024;

/** Reads a screenshot only when it is a real PNG file at that path in the worktree, so a session can't get another file uploaded through a symlink. */
export const readScreenshot = async (worktree: string, path: string) => {
	const expected = join(await realpath(worktree), path);
	const [real, stats] = await Promise.all([
		realpath(join(worktree, path)),
		lstat(join(worktree, path)),
	]);
	if (real !== expected || !stats.isFile()) {
		throw new Error(`${path} is not a file in the worktree`);
	}
	if (stats.size > maxScreenshotBytes) throw new Error(`${path} is too large`);
	const content = await readFile(real);
	if (!content.subarray(0, pngSignature.length).equals(pngSignature)) {
		throw new Error(`${path} is not a PNG`);
	}
	return content;
};

const isNotFound = (error: unknown) =>
	error instanceof GhError && error.status === 404;

export const createGithub = (gh: Gh = ghCli) => {
	const api = (
		method: "GET" | "POST" | "PUT" | "DELETE",
		path: string,
		body?: unknown,
	) =>
		body === undefined
			? gh(["api", "-X", method, path])
			: gh(["api", "-X", method, path, "--input", "-"], JSON.stringify(body));

	const list = async (path: string) =>
		lines(await gh(["api", "--paginate", path, "--jq", ".[]"]));

	let fullName: Promise<string> | undefined;
	const repoName = () => {
		fullName ??= gh(["api", repo, "--jq", ".full_name"]).then((out) =>
			out.trim(),
		);
		return fullName;
	};

	let assetsReady: Promise<void> | undefined;
	const ensureAssetsBranch = () => {
		assetsReady ??= (async () => {
			try {
				await api("GET", `${repo}/git/ref/heads/${assetsBranch}`);
				return;
			} catch (error) {
				if (!isNotFound(error)) throw error;
			}
			const tree = JSON.parse(
				await api("POST", `${repo}/git/trees`, {
					tree: [
						{
							path: "README.md",
							mode: "100644",
							type: "blob",
							content: "Screenshots the agent runner posts on issues.\n",
						},
					],
				}),
			) as { sha: string };
			const commit = JSON.parse(
				await api("POST", `${repo}/git/commits`, {
					message: "Start the agent runner's screenshot branch",
					tree: tree.sha,
					parents: [],
				}),
			) as { sha: string };
			await api("POST", `${repo}/git/refs`, {
				ref: `refs/heads/${assetsBranch}`,
				sha: commit.sha,
			});
		})();
		assetsReady.catch(() => {
			assetsReady = undefined;
		});
		return assetsReady;
	};

	/** The branch's tip on GitHub, or undefined when it doesn't exist there. */
	const remoteBranchTip = async (branch: string) => {
		try {
			return refSchema.parse(
				JSON.parse(await api("GET", `${repo}/git/ref/heads/${branch}`)),
			).object.sha;
		} catch (error) {
			if (isNotFound(error)) return undefined;
			throw error;
		}
	};

	return {
		currentUser: async () =>
			(await gh(["api", "user", "--jq", ".login"])).trim(),

		listTickets: async (parent: number): Promise<Ticket[]> => {
			const issues = z
				.array(issueSchema)
				.parse(await list(`${repo}/issues/${parent}/sub_issues?per_page=100`));
			return Promise.all(
				issues.map(async (issue) => {
					const hasBlockers =
						(issue.issue_dependencies_summary?.total_blocked_by ?? 0) > 0;
					const blockers = hasBlockers
						? z
								.array(issueSchema.pick({ number: true, state: true }))
								.parse(
									await list(
										`${repo}/issues/${issue.number}/dependencies/blocked_by?per_page=100`,
									),
								)
						: [];
					return {
						number: issue.number,
						title: issue.title,
						state: issue.state,
						labels: issue.labels.map((l) => l.name),
						openBlockers: blockers
							.filter((blocker) => blocker.state === "open")
							.map((blocker) => blocker.number),
					};
				}),
			);
		},

		getIssue: async (issue: number) => {
			const parsed = issueSchema.parse(
				JSON.parse(await api("GET", `${repo}/issues/${issue}`)),
			);
			return {
				number: parsed.number,
				title: parsed.title,
				state: parsed.state,
				labels: parsed.labels.map((l) => l.name),
			};
		},

		getPr: async (pr: number): Promise<PrFacts> => {
			const parsed = prSchema.parse(
				JSON.parse(await api("GET", `${repo}/pulls/${pr}`)),
			);
			return {
				number: parsed.number,
				state: parsed.state,
				merged: parsed.merged,
				headSha: parsed.head.sha,
			};
		},

		remoteBranchTip,

		/** Deletes the branch on GitHub only while its tip is `expectedSha`. */
		deleteBranch: async (
			branch: string,
			expectedSha: string,
		): Promise<"deleted" | "gone" | "moved"> => {
			const tip = await remoteBranchTip(branch);
			if (tip === undefined) return "gone";
			if (tip !== expectedSha) return "moved";
			try {
				await api("DELETE", `${repo}/git/refs/heads/${branch}`);
				return "deleted";
			} catch (error) {
				if (
					error instanceof GhError &&
					(error.status === 404 || error.status === 422)
				) {
					return "gone";
				}
				throw error;
			}
		},

		changeLabels: async (
			issue: number,
			{ add, remove }: { add: string[]; remove: string[] },
		) => {
			if (add.length > 0) {
				await api("POST", `${repo}/issues/${issue}/labels`, { labels: add });
			}
			for (const name of remove) {
				try {
					await api(
						"DELETE",
						`${repo}/issues/${issue}/labels/${encodeURIComponent(name)}`,
					);
				} catch (error) {
					if (!isNotFound(error)) throw error;
				}
			}
		},

		postComment: async (issue: number, body: string) =>
			(
				JSON.parse(
					await api("POST", `${repo}/issues/${issue}/comments`, { body }),
				) as { html_url: string }
			).html_url,

		ensureLabels: async () => {
			const existing = new Set(
				z
					.array(z.object({ name: z.string() }))
					.parse(await list(`${repo}/labels?per_page=100`))
					.map((l) => l.name),
			);
			const created: Label[] = [];
			for (const definition of labelDefinitions) {
				if (existing.has(definition.name)) continue;
				await api("POST", `${repo}/labels`, definition);
				created.push(definition.name);
			}
			return created;
		},

		/** Returns a URL pinned to the upload's commit, so a later upload to the same path doesn't change older comments. */
		uploadScreenshot: async (
			issue: number,
			worktree: string,
			screenshot: string,
		) => {
			const content = (await readScreenshot(worktree, screenshot)).toString(
				"base64",
			);
			await ensureAssetsBranch();
			const path = `${issue}/${basename(screenshot)}`;
			let sha: string | undefined;
			try {
				sha = (
					JSON.parse(
						await api("GET", `${repo}/contents/${path}?ref=${assetsBranch}`),
					) as { sha: string }
				).sha;
			} catch (error) {
				if (!isNotFound(error)) throw error;
			}
			const response = JSON.parse(
				await api("PUT", `${repo}/contents/${path}`, {
					message: `Screenshot for #${issue}`,
					content,
					branch: assetsBranch,
					...(sha ? { sha } : {}),
				}),
			) as { commit: { sha: string } };
			return `https://raw.githubusercontent.com/${await repoName()}/${response.commit.sha}/${path}`;
		},

		createPr: async ({
			branch,
			title,
			body,
			labels,
		}: {
			branch: string;
			title: string;
			body: string;
			labels: string[];
		}) =>
			(
				await gh(
					[
						"pr",
						"create",
						"--base",
						"master",
						"--head",
						branch,
						"--title",
						title,
						"--body-file",
						"-",
						...labels.flatMap((name) => ["--label", name]),
					],
					body,
				)
			).trim(),
	};
};

export type Github = ReturnType<typeof createGithub>;
