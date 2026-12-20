import { afterAll, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	accountId,
	childEnv,
	parseLines,
	parseSession,
	resumePrompt,
	runSession,
	sessionArgs,
} from "../claude";

const result = (fields: Record<string, unknown>) => ({
	type: "result",
	subtype: "success",
	is_error: false,
	result: "",
	...fields,
});

const rateLimit = (status: string, resetsAt?: number) => ({
	type: "rate_limit_event",
	rate_limit_info: { status, resetsAt, rateLimitType: "five_hour" },
});

describe("parseSession", () => {
	test("returns a valid structured result", () => {
		const outcome = parseSession(
			[
				rateLimit("allowed", 1),
				result({
					structured_output: {
						status: "needs_human",
						summary: "Two decisions",
						comment: "Q?",
					},
				}),
			],
			"questions",
		);
		expect(outcome).toEqual({
			kind: "result",
			result: {
				status: "needs_human",
				summary: "Two decisions",
				comment: "Q?",
			},
		});
	});

	test("treats a missing structured_output as failed", () => {
		const outcome = parseSession(
			[result({ result: "I finished, here is prose." })],
			"plan",
		);
		expect(outcome.kind).toBe("failed");
		if (outcome.kind === "failed") {
			expect(outcome.summary).toContain("without a structured result");
			expect(outcome.summary).toContain("I finished, here is prose.");
		}
	});

	test("keeps the answer when a background task ends after it", () => {
		const outcome = parseSession(
			[
				result({
					structured_output: { status: "done", summary: "Nothing to decide" },
				}),
				result({ result: "That background task doesn't matter." }),
			],
			"questions",
		);
		expect(outcome).toEqual({
			kind: "result",
			result: { status: "done", summary: "Nothing to decide" },
		});
	});

	test("treats a structured result that breaks the step's rules as failed", () => {
		const outcome = parseSession(
			[result({ structured_output: { status: "needs_human", summary: "x" } })],
			"questions",
		);
		expect(outcome.kind).toBe("failed");
		if (outcome.kind === "failed") {
			expect(outcome.summary).toContain("needs_human requires a comment");
		}
	});

	test("a rejected rate limit with an error result is a usage-limit stop", () => {
		expect(
			parseSession(
				[
					rateLimit("allowed", 100),
					rateLimit("rejected", 1_900_000_000),
					result({
						is_error: true,
						result: "You've hit your session limit · resets 3:45pm",
					}),
				],
				"phase",
			),
		).toEqual({ kind: "usage-limit", resetsAt: 1_900_000_000 });
	});

	test("a limit message without a rate limit event is a usage-limit stop without a reset time", () => {
		expect(
			parseSession(
				[
					result({
						is_error: true,
						result: "You've hit your weekly limit · resets Mon 12:00am",
					}),
				],
				"phase",
			),
		).toEqual({ kind: "usage-limit" });
		expect(
			parseSession(
				[result({ is_error: true, api_error_status: 429 })],
				"phase",
			),
		).toEqual({ kind: "usage-limit" });
	});

	test("an API error that isn't a limit is a failure", () => {
		const outcome = parseSession(
			[
				result({
					is_error: true,
					api_error_status: 500,
					result: "API Error: 500",
				}),
			],
			"phase",
		);
		expect(outcome.kind).toBe("failed");
	});

	test("a stream without a result is incomplete, or a usage-limit stop after a rejection", () => {
		expect(parseSession([{ type: "system" }], "plan")).toEqual({
			kind: "incomplete",
		});
		expect(parseSession([rateLimit("rejected", 5)], "plan")).toEqual({
			kind: "usage-limit",
			resetsAt: 5,
		});
	});

	test("parses stream-json output and skips broken lines", () => {
		const output = [
			JSON.stringify({ type: "system" }),
			"not json",
			"",
			JSON.stringify(
				result({
					structured_output: { status: "done", summary: "Nothing to decide" },
				}),
			),
		].join("\n");
		expect(parseSession(parseLines(output), "questions").kind).toBe("result");
	});
});

describe("runSession", async () => {
	const dir = await mkdtemp(join(tmpdir(), "agent-session-"));
	afterAll(() => rm(dir, { recursive: true, force: true }));

	const run = (script: string, timeoutMs: number) =>
		runSession({
			args: [process.execPath, "-e", script],
			cwd: dir,
			logPath: join(dir, "session.jsonl"),
			timeoutMs,
			signal: new AbortController().signal,
			exitGraceMs: 50,
		});
	const hang = "setInterval(() => {}, 1000);";

	test("stops a process that stays alive after its answer", async () => {
		const answer = JSON.stringify(
			result({
				structured_output: { status: "done", summary: "Nothing to decide" },
			}),
		);
		const [start, end] = [answer.slice(0, 40), `${answer.slice(40)}\n`];
		const ended = await run(
			`process.stdout.write(${JSON.stringify(start)});
			setTimeout(() => process.stdout.write(${JSON.stringify(end)}), 50);
			${hang}`,
			4_000,
		);
		expect(ended.timedOut).toBe(false);
		expect(ended.aborted).toBe(false);
		expect(parseSession(parseLines(ended.output), "questions").kind).toBe(
			"result",
		);
	});

	test("a result without an answer doesn't stop the process early", async () => {
		const prose = `${JSON.stringify(result({ result: "Still working" }))}\n`;
		const ended = await run(
			`process.stdout.write(${JSON.stringify(prose)}); ${hang}`,
			500,
		);
		expect(ended.timedOut).toBe(true);
	});
});

describe("sessionArgs", () => {
	const base = {
		prompt: "/ticket-questions 7",
		step: "questions" as const,
		contract: "contract text",
		sessionId: "0b3c7a5e-0000-4000-8000-000000000000",
	};

	test("a new session runs the prompt under the runner's session id", () => {
		const args = sessionArgs({ ...base, resume: false });
		expect(args.slice(0, 5)).toEqual([
			"claude",
			"-p",
			"/ticket-questions 7",
			"--session-id",
			base.sessionId,
		]);
		expect(args).toContain("--json-schema");
		expect(args.join(" ")).toContain("--permission-mode auto");
		expect(args.join(" ")).toContain("--output-format stream-json --verbose");
		expect(args.at(-2)).toBe("--append-system-prompt");
		expect(args.at(-1)).toBe("contract text");
	});

	test("a resumed session continues the same session", () => {
		const args = sessionArgs({ ...base, resume: true });
		expect(args.slice(0, 5)).toEqual([
			"claude",
			"-p",
			resumePrompt,
			"--resume",
			base.sessionId,
		]);
		expect(args).not.toContain("--session-id");
	});
});

describe("childEnv", () => {
	test("puts NixOS libraries on the library path and drops the parent session's markers", () => {
		expect(
			childEnv({
				PATH: "/bin",
				NIX_LD_LIBRARY_PATH: "/nix/lib",
				LD_LIBRARY_PATH: "/usr/lib",
				CLAUDECODE: "1",
				CLAUDE_CODE_ENTRYPOINT: "cli",
			}),
		).toEqual({
			PATH: "/bin",
			NIX_LD_LIBRARY_PATH: "/nix/lib",
			LD_LIBRARY_PATH: "/nix/lib:/usr/lib",
		});
		expect(childEnv({ PATH: "/bin" })).toEqual({ PATH: "/bin" });
	});
});

describe("accountId", () => {
	const status = (fields: Record<string, unknown>) => ({
		loggedIn: true,
		authMethod: "claude.ai",
		email: "one@example.com",
		orgId: "org-1",
		...fields,
	});

	test("tells accounts apart by email and organization", () => {
		const one = accountId(status({}));
		expect(one).toBeString();
		expect(accountId(status({}))).toBe(one);
		expect(accountId(status({ email: "two@example.com" }))).not.toBe(one);
		expect(accountId(status({ orgId: "org-2" }))).not.toBe(one);
	});

	test("doesn't keep the email in plain text", () => {
		expect(accountId(status({}))).not.toContain("one@example.com");
	});

	test("is unknown when logged out or the output is unexpected", () => {
		expect(accountId(status({ loggedIn: false }))).toBeUndefined();
		expect(
			accountId(status({ email: undefined, orgId: undefined })),
		).toBeUndefined();
		expect(accountId("not json")).toBeUndefined();
	});
});
