import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { z } from "zod";
import {
	resultJsonSchema,
	resultSchema,
	type Step,
	type StepResult,
} from "./result";

export const resumePrompt = "continue";

export const sessionArgs = ({
	prompt,
	step,
	contract,
	sessionId,
	resume,
}: {
	prompt: string;
	step: Step;
	contract: string;
	sessionId: string;
	resume: boolean;
}) => [
	"claude",
	"-p",
	resume ? resumePrompt : prompt,
	...(resume ? ["--resume", sessionId] : ["--session-id", sessionId]),
	"--permission-mode",
	"auto",
	"--output-format",
	"stream-json",
	"--verbose",
	"--json-schema",
	resultJsonSchema(step),
	"--append-system-prompt",
	contract,
];

export type SessionOutcome =
	| { kind: "result"; result: StepResult }
	| { kind: "usage-limit"; resetsAt?: number }
	| { kind: "failed"; summary: string }
	/** The stream has no result line: the process was stopped or crashed. */
	| { kind: "incomplete" };

export const parseLines = (output: string): unknown[] =>
	output
		.split("\n")
		.filter((line) => line.trim())
		.flatMap((line) => {
			try {
				return [JSON.parse(line) as unknown];
			} catch {
				return [];
			}
		});

const rateLimitEvent = z.object({
	type: z.literal("rate_limit_event"),
	rate_limit_info: z.object({
		status: z.string(),
		resetsAt: z.number().optional(),
	}),
});

const resultMessage = z.object({
	type: z.literal("result"),
	subtype: z.string().optional(),
	is_error: z.boolean().optional(),
	result: z.string().nullish(),
	structured_output: z.unknown().optional(),
	api_error_status: z.number().nullish(),
});

const usageLimitText = /hit your .*limit|usage limit/i;

const short = (text: string) =>
	text.length > 300 ? `${text.slice(0, 300)}…` : text;

const matching = <T>(messages: unknown[], schema: z.ZodType<T>) =>
	messages.flatMap((message) => {
		const parsed = schema.safeParse(message);
		return parsed.success ? [parsed.data] : [];
	});

const usageLimit = (resetsAt: number | undefined): SessionOutcome =>
	resetsAt === undefined
		? { kind: "usage-limit" }
		: { kind: "usage-limit", resetsAt };

export const parseSession = (
	messages: unknown[],
	step: Step,
): SessionOutcome => {
	const result = matching(messages, resultMessage).at(-1);
	const rejected = matching(messages, rateLimitEvent)
		.filter((event) => event.rate_limit_info.status === "rejected")
		.at(-1);

	if (!result) {
		return rejected
			? usageLimit(rejected.rate_limit_info.resetsAt)
			: { kind: "incomplete" };
	}

	if (result.structured_output != null && result.is_error !== true) {
		const parsed = resultSchema(step).safeParse(result.structured_output);
		if (parsed.success) return { kind: "result", result: parsed.data };
		return {
			kind: "failed",
			summary: `the structured result is invalid: ${short(
				parsed.error.issues
					.map((issue) => `${issue.path.join(".")}: ${issue.message}`)
					.join("; "),
			)}`,
		};
	}

	const text = result.result ?? "";
	if (
		rejected ||
		(result.is_error === true &&
			(result.api_error_status === 429 || usageLimitText.test(text)))
	) {
		return usageLimit(rejected?.rate_limit_info.resetsAt);
	}

	return {
		kind: "failed",
		summary: `the session ended without a structured result (${
			result.subtype ?? "unknown"
		}${text ? `: ${short(text)}` : ""})`,
	};
};

export const childEnv = (env: Record<string, string | undefined>) => {
	const { CLAUDECODE: _, CLAUDE_CODE_ENTRYPOINT: __, ...rest } = env;
	const libraryPath = [env["NIX_LD_LIBRARY_PATH"], env["LD_LIBRARY_PATH"]]
		.filter(Boolean)
		.join(":");
	return libraryPath ? { ...rest, LD_LIBRARY_PATH: libraryPath } : rest;
};

export type SessionRun = {
	output: string;
	exitCode: number;
	timedOut: boolean;
	aborted: boolean;
	durationMs: number;
};

const stopGraceMs = 10_000;

export const runSession = async ({
	args,
	cwd,
	logPath,
	timeoutMs,
	signal,
}: {
	args: string[];
	cwd: string;
	logPath: string;
	timeoutMs: number;
	signal: AbortSignal;
}): Promise<SessionRun> => {
	await mkdir(dirname(logPath), { recursive: true });
	const log = Bun.file(logPath).writer();
	const started = Date.now();
	const proc = Bun.spawn(args, {
		cwd,
		env: childEnv(process.env),
		stdin: "ignore",
		stdout: "pipe",
		stderr: "pipe",
	});

	let timedOut = false;
	let aborted = false;
	const stop = () => {
		proc.kill("SIGTERM");
		setTimeout(() => proc.kill("SIGKILL"), stopGraceMs).unref();
	};
	const timer = setTimeout(
		() => {
			timedOut = true;
			stop();
		},
		Math.max(timeoutMs, 0),
	);
	const onAbort = () => {
		aborted = true;
		stop();
	};
	if (signal.aborted) onAbort();
	signal.addEventListener("abort", onAbort, { once: true });

	const decoder = new TextDecoder();
	let output = "";
	const collect = async () => {
		for await (const chunk of proc.stdout) {
			output += decoder.decode(chunk, { stream: true });
			log.write(chunk);
		}
	};
	const [, stderr, exitCode] = await Promise.all([
		collect(),
		new Response(proc.stderr).text(),
		proc.exited,
	]);
	clearTimeout(timer);
	signal.removeEventListener("abort", onAbort);
	if (stderr.trim()) {
		log.write(`${JSON.stringify({ type: "runner_stderr", text: stderr })}\n`);
	}
	await log.end();

	return {
		output,
		exitCode,
		timedOut,
		aborted,
		durationMs: Date.now() - started,
	};
};
