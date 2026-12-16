import { basename } from "node:path";
import { z } from "zod";

export const steps = ["questions", "plan", "phase", "ship"] as const;
export type Step = (typeof steps)[number];

const screenshotPlaceholder = /!\[[^\]]*\]\(screenshot:([^)\s]+)\)/g;

export const screenshotRefs = (markdown: string) =>
	[...markdown.matchAll(screenshotPlaceholder)].map(([, file]) => file ?? "");

const resultObject = z.object({
	status: z
		.enum(["done", "needs_human", "failed"])
		.describe(
			"done: the step finished. needs_human: a decision is needed from the owner. failed: the step can't finish.",
		),
	summary: z
		.string()
		.trim()
		.min(1)
		.describe("One or two lines on what happened, for the runner's log."),
	comment: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe(
			"Markdown for the issue comment; required for needs_human. Embed screenshots as ![caption](screenshot:<file name>).",
		),
	screenshots: z
		.array(
			z
				.string()
				.regex(
					/^\.agent-screenshots\/[\w.-]+\.png$/,
					"must be a .png directly in .agent-screenshots/",
				),
		)
		.optional()
		.describe("Worktree paths of the screenshots the comment embeds."),
	prTitle: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe(
			"Ship step only. Single-line PR title in the repo's commit style.",
		),
	prBody: z
		.string()
		.trim()
		.min(1)
		.optional()
		.describe("Ship step only. Two or three lines, then Closes #<issue>."),
});

export type StepResult = z.infer<typeof resultObject>;

export const resultSchema = (step: Step) =>
	resultObject.superRefine((result, ctx) => {
		if (result.status === "needs_human" && !result.comment) {
			ctx.addIssue({
				code: "custom",
				path: ["comment"],
				message: "needs_human requires a comment",
			});
		}

		const files = new Set(
			(result.screenshots ?? []).map((path) => basename(path)),
		);
		for (const file of screenshotRefs(result.comment ?? "")) {
			if (!files.has(file)) {
				ctx.addIssue({
					code: "custom",
					path: ["comment"],
					message: `screenshot:${file} is not in screenshots`,
				});
			}
		}

		if (step === "ship" && result.status === "done") {
			if (!result.prTitle || result.prTitle.includes("\n")) {
				ctx.addIssue({
					code: "custom",
					path: ["prTitle"],
					message: "a finished ship step needs a single-line prTitle",
				});
			}
			if (!result.prBody) {
				ctx.addIssue({
					code: "custom",
					path: ["prBody"],
					message: "a finished ship step needs a prBody",
				});
			}
		}
	});

// claude -p silently drops --json-schema when the schema has a $schema key
export const resultJsonSchema = (step: Step) => {
	const { $schema: _, ...schema } = z.toJSONSchema(
		step === "ship"
			? resultObject
			: resultObject.omit({ prTitle: true, prBody: true }),
	);
	return JSON.stringify(schema);
};
