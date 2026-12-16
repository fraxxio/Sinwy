import { describe, expect, test } from "bun:test";
import {
	resultJsonSchema,
	resultSchema,
	type Step,
	screenshotRefs,
	steps,
} from "../result";

const parse = (step: Step, value: unknown) =>
	resultSchema(step).safeParse(value);

const issuePaths = (step: Step, value: unknown) => {
	const result = parse(step, value);
	return result.success
		? []
		: result.error.issues.map(({ path }) => path.join("."));
};

describe("resultSchema", () => {
	test.each(
		steps,
	)("rejects needs_human without a comment in the %s step", (step) => {
		expect(
			issuePaths(step, { status: "needs_human", summary: "Two options" }),
		).toEqual(["comment"]);
		expect(
			issuePaths(step, {
				status: "needs_human",
				summary: "Two options",
				comment: "  ",
			}),
		).toContain("comment");
	});

	test("accepts a questions result with a comment and its screenshots", () => {
		const result = parse("questions", {
			status: "needs_human",
			summary: "Asked where to prompt for a description",
			comment:
				"Context.\n\n1. **Where** ![The panel](screenshot:panel.png)\n![Publish](screenshot:publish.png)",
			screenshots: [
				".agent-screenshots/panel.png",
				".agent-screenshots/publish.png",
			],
		});
		expect(result.success).toBe(true);
	});

	test("accepts a questions result with nothing to ask", () => {
		expect(
			parse("questions", { status: "done", summary: "Nothing to decide" })
				.success,
		).toBe(true);
	});

	test.each([
		"plan",
		"phase",
	] as const)("accepts a finished %s step", (step) => {
		expect(
			parse(step, { status: "done", summary: "Phase 1 committed" }).success,
		).toBe(true);
	});

	test("accepts a failed step with only a summary", () => {
		expect(
			parse("phase", { status: "failed", summary: "verify fails" }).success,
		).toBe(true);
	});

	test("accepts a finished ship step with a PR title and body", () => {
		const result = parse("ship", {
			status: "done",
			summary: "Rebased, verify passes",
			prTitle: "feat(web): ask for a photo description at publish",
			prBody:
				"Publish checks warn about photos without a description.\n\nCloses #111",
		});
		expect(result.success).toBe(true);
	});

	test("rejects a finished ship step without a PR title or body", () => {
		expect(issuePaths("ship", { status: "done", summary: "Shipped" })).toEqual([
			"prTitle",
			"prBody",
		]);
		expect(
			issuePaths("ship", {
				status: "done",
				summary: "Shipped",
				prTitle: "feat(web): one\ntwo",
				prBody: "Closes #1",
			}),
		).toEqual(["prTitle"]);
	});

	test("accepts a failed ship step without a PR title", () => {
		expect(
			parse("ship", { status: "failed", summary: "Rebase conflicts" }).success,
		).toBe(true);
	});

	test("rejects a comment that embeds a screenshot it doesn't list", () => {
		expect(
			issuePaths("questions", {
				status: "needs_human",
				summary: "s",
				comment: "![a](screenshot:missing.png)",
				screenshots: [".agent-screenshots/other.png"],
			}),
		).toEqual(["comment"]);
	});

	test.each([
		"Sinwy.Backend/.env",
		".agent-screenshots/../.env",
		".agent-screenshots/nested/a.png",
		"/tmp/a.png",
		".agent-screenshots/a.jpg",
	])("refuses the screenshot path %p", (path) => {
		expect(
			issuePaths("questions", {
				status: "done",
				summary: "s",
				screenshots: [path],
			}),
		).toEqual(["screenshots.0"]);
	});

	test("rejects an unknown status", () => {
		expect(parse("plan", { status: "blocked", summary: "s" }).success).toBe(
			false,
		);
	});
});

describe("screenshotRefs", () => {
	test("returns the file of each placeholder and ignores other images", () => {
		expect(
			screenshotRefs(
				"![A](screenshot:a.png) ![B](https://x/b.png) ![](screenshot:c-1.png)",
			),
		).toEqual(["a.png", "c-1.png"]);
	});
});

describe("resultJsonSchema", () => {
	test.each(steps)("leaves out the $schema key for the %s step", (step) => {
		expect(JSON.parse(resultJsonSchema(step))).not.toHaveProperty("$schema");
	});

	test("offers the PR fields only to the ship step", () => {
		const properties = (step: Step) =>
			Object.keys(JSON.parse(resultJsonSchema(step)).properties);
		expect(properties("questions")).not.toContain("prTitle");
		expect(properties("ship")).toEqual(
			expect.arrayContaining(["prTitle", "prBody"]),
		);
		expect(JSON.parse(resultJsonSchema("phase")).required).toEqual([
			"status",
			"summary",
		]);
	});
});
