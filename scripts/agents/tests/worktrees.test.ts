import { describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	branchName,
	discardPlan,
	readPlan,
	removalRefusal,
} from "../worktrees";

const facts = {
	mainCheckout: "/repos/Sinwy",
	root: "/repos/Sinwy-worktrees",
	registered: ["/repos/Sinwy", "/repos/Sinwy-worktrees/12-fix-copy"],
	status: "",
};

describe("discardPlan", () => {
	test("removes only the ticket's plan, and is fine without one", async () => {
		const worktree = await mkdtemp(join(tmpdir(), "agent-plan-"));
		try {
			await mkdir(join(worktree, "docs"));
			await writeFile(join(worktree, "docs/issue-7-plan.md"), "seven");
			await writeFile(join(worktree, "docs/issue-8-plan.md"), "eight");
			await discardPlan(worktree, 7);
			await discardPlan(worktree, 7);
			expect(await readPlan(worktree, 7)).toBeUndefined();
			expect(await readPlan(worktree, 8)).toBe("eight");
		} finally {
			await rm(worktree, { recursive: true, force: true });
		}
	});
});

describe("removalRefusal", () => {
	test("allows a clean worktree of this repository in the worktrees folder", () => {
		expect(
			removalRefusal({ ...facts, path: "/repos/Sinwy-worktrees/12-fix-copy" }),
		).toBeUndefined();
	});

	test("never removes the main checkout", () => {
		expect(
			removalRefusal({
				...facts,
				path: "/repos/Sinwy",
				root: "/repos",
			}),
		).toBe("it is the main checkout");
		expect(removalRefusal({ ...facts, path: "/repos/Sinwy/" })).toBe(
			"it is the main checkout",
		);
	});

	test("never removes a dirty worktree", () => {
		for (const status of [" M src/a.ts\n", "?? notes.md\n", "D  old.ts\n"]) {
			expect(
				removalRefusal({
					...facts,
					path: "/repos/Sinwy-worktrees/12-fix-copy",
					status,
				}),
			).toBe("it has uncommitted changes");
		}
	});

	test("refuses paths outside the worktrees folder or nested in it", () => {
		for (const path of [
			"/repos/other",
			"/repos/Sinwy-worktrees",
			"/repos/Sinwy-worktrees/../Sinwy",
			"/repos/Sinwy-worktrees/12-fix-copy/Sinwy.Backend",
		]) {
			expect(removalRefusal({ ...facts, path })).toBeString();
		}
	});

	test("refuses a folder git doesn't know as a worktree", () => {
		expect(
			removalRefusal({ ...facts, path: "/repos/Sinwy-worktrees/13-other" }),
		).toBe("it is not a worktree of this repository");
	});
});

describe("branchName", () => {
	test("is the issue number and a short slug of the title", () => {
		expect(branchName(112, "Mark a photo as decorative (alt text)")).toBe(
			"112-mark-a-photo-as-decorative-alt-text",
		);
		expect(branchName(5, "Émoji ✨ & spaces")).toBe("5-emoji-spaces");
		expect(branchName(9, "!!!")).toBe("9");
		expect(branchName(1, "a".repeat(60))).toBe(`1-${"a".repeat(40)}`);
	});
});
