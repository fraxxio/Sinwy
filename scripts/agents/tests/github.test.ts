import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	createGithub,
	type Gh,
	GhError,
	pushCommand,
	readScreenshot,
} from "../github";

type Call = { args: string[]; input?: string | undefined };

const fakeGh = (respond: (call: Call) => string) => {
	const calls: Call[] = [];
	const gh: Gh = (args, input) => {
		const call = { args, input };
		calls.push(call);
		return Promise.resolve().then(() => respond(call));
	};
	return { gh, calls };
};

const notFound = () => {
	throw new GhError("Not Found", 404);
};

describe("listTickets", () => {
	test("keeps only open blockers and fetches them only when there are any", async () => {
		const issue = (number: number, total: number) =>
			JSON.stringify({
				number,
				title: `T${number}`,
				state: "open",
				labels: [{ name: "agent:answered" }],
				issue_dependencies_summary: { total_blocked_by: total },
			});
		const { gh, calls } = fakeGh(({ args }) => {
			const path = args[2] ?? "";
			if (path.includes("/sub_issues"))
				return `${issue(1, 0)}\n${issue(2, 2)}\n`;
			if (path.includes("/issues/2/dependencies/blocked_by")) {
				return '{"number":5,"state":"closed"}\n{"number":6,"state":"open"}\n';
			}
			throw new Error(`unexpected ${path}`);
		});

		expect(await createGithub(gh).listTickets(73)).toEqual([
			{
				number: 1,
				title: "T1",
				state: "open",
				labels: ["agent:answered"],
				openBlockers: [],
			},
			{
				number: 2,
				title: "T2",
				state: "open",
				labels: ["agent:answered"],
				openBlockers: [6],
			},
		]);
		expect(calls).toHaveLength(2);
	});
});

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1]);

const worktreeWith = async (files: Record<string, string | Buffer>) => {
	const dir = await mkdtemp(join(tmpdir(), "gh-test-"));
	await mkdir(join(dir, ".agent-screenshots"));
	for (const [name, content] of Object.entries(files)) {
		await writeFile(join(dir, ".agent-screenshots", name), content);
	}
	return dir;
};

describe("readScreenshot", () => {
	test("reads a PNG in the worktree", async () => {
		const dir = await worktreeWith({ "a.png": png });
		expect(await readScreenshot(dir, ".agent-screenshots/a.png")).toEqual(png);
	});

	test("refuses a file that isn't a PNG", async () => {
		const dir = await worktreeWith({ "a.png": "SECRET=1" });
		await expect(
			readScreenshot(dir, ".agent-screenshots/a.png"),
		).rejects.toThrow("is not a PNG");
	});

	test("refuses a symlink, even to a PNG", async () => {
		const outside = await worktreeWith({ "real.png": png });
		const dir = await worktreeWith({});
		await symlink(
			join(outside, ".agent-screenshots", "real.png"),
			join(dir, ".agent-screenshots", "a.png"),
		);
		await expect(
			readScreenshot(dir, ".agent-screenshots/a.png"),
		).rejects.toThrow("is not a file in the worktree");
	});

	test("refuses a symlinked screenshot folder", async () => {
		const outside = await worktreeWith({ "a.png": png });
		const dir = await mkdtemp(join(tmpdir(), "gh-test-"));
		await symlink(
			join(outside, ".agent-screenshots"),
			join(dir, ".agent-screenshots"),
		);
		await expect(
			readScreenshot(dir, ".agent-screenshots/a.png"),
		).rejects.toThrow("is not a file in the worktree");
	});
});

describe("uploadScreenshot", () => {
	test("creates the orphan branch once and pins the URL to the upload's commit", async () => {
		const dir = await worktreeWith({ "a.png": png });
		const file = ".agent-screenshots/a.png";

		const { gh, calls } = fakeGh(({ args }) => {
			const [, , method, path = ""] = args;
			if (args[1] === "repos/{owner}/{repo}") return "fraxxio/Sinwy\n";
			if (method === "GET") return notFound();
			if (path.endsWith("/git/trees")) return '{"sha":"tree1"}';
			if (path.endsWith("/git/commits")) return '{"sha":"root1"}';
			if (path.endsWith("/git/refs")) return "{}";
			if (method === "PUT") return '{"commit":{"sha":"c1"}}';
			throw new Error(`unexpected ${args.join(" ")}`);
		});

		const github = createGithub(gh);
		expect(await github.uploadScreenshot(111, dir, file)).toBe(
			"https://raw.githubusercontent.com/fraxxio/Sinwy/c1/111/a.png",
		);
		await github.uploadScreenshot(111, dir, file);

		const posts = calls.filter((c) => c.args[2] === "POST");
		expect(posts.map((c) => c.args[3])).toEqual([
			"repos/{owner}/{repo}/git/trees",
			"repos/{owner}/{repo}/git/commits",
			"repos/{owner}/{repo}/git/refs",
		]);
		expect(JSON.parse(posts[1]?.input ?? "")).toMatchObject({ parents: [] });

		const put = calls.find((c) => c.args[2] === "PUT");
		expect(put?.args[3]).toBe("repos/{owner}/{repo}/contents/111/a.png");
		expect(JSON.parse(put?.input ?? "")).toEqual({
			message: "Screenshot for #111",
			content: png.toString("base64"),
			branch: "agent-assets",
		});
	});
});

describe("deleteBranch", () => {
	const remote = (tip: string | undefined, deleteStatus?: number) =>
		fakeGh(({ args }) => {
			const [, , method] = args;
			if (method === "GET") {
				return tip === undefined
					? notFound()
					: JSON.stringify({ object: { sha: tip } });
			}
			if (method === "DELETE") {
				if (deleteStatus) throw new GhError("gone", deleteStatus);
				return "";
			}
			throw new Error(`unexpected ${args.join(" ")}`);
		});

	test("deletes the branch only while its tip is the expected sha", async () => {
		const ok = remote("abc");
		expect(await createGithub(ok.gh).deleteBranch("1-a", "abc")).toBe(
			"deleted",
		);
		expect(ok.calls.at(-1)?.args.slice(2, 4)).toEqual([
			"DELETE",
			"repos/{owner}/{repo}/git/refs/heads/1-a",
		]);

		const moved = remote("def");
		expect(await createGithub(moved.gh).deleteBranch("1-a", "abc")).toBe(
			"moved",
		);
		expect(moved.calls.some((c) => c.args[2] === "DELETE")).toBe(false);
	});

	test.each([
		[undefined, undefined],
		["abc", 404],
		["abc", 422],
	])("a missing branch (tip %p, delete %p) counts as gone", async (tip, status) => {
		const { gh } = remote(tip, status);
		expect(await createGithub(gh).deleteBranch("1-a", "abc")).toBe("gone");
	});
});

describe("pushCommand", () => {
	test("authenticates through gh and never prompts", () => {
		const cmd = pushCommand("12-fix-copy");
		expect(cmd.slice(0, 2)).toEqual(["env", "GIT_TERMINAL_PROMPT=0"]);
		const helpers = cmd.flatMap((arg, i) => (cmd[i - 1] === "-c" ? [arg] : []));
		expect(helpers).toEqual([
			"credential.helper=",
			"credential.helper=!gh auth git-credential",
		]);
		expect(cmd.slice(-4)).toEqual(["push", "-u", "origin", "12-fix-copy"]);
	});
});
