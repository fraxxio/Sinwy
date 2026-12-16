import { describe, expect, test } from "bun:test";
import {
	assertSlotDatabase,
	checkWorktree,
	insideWorktree,
	listenerPids,
	parseSlot,
	slotConfig,
	withSlotEnv,
} from "../slots";

describe("parseSlot", () => {
	test.each(["1", "2", "3"])("accepts slot %s", (value) => {
		expect(parseSlot(value)).toBe(Number(value));
	});

	test.each([
		"0",
		"4",
		"-1",
		"1.5",
		"01x",
		"",
		" 1",
		"one",
		undefined,
	])("refuses %p", (value) => {
		expect(() => parseSlot(value)).toThrow();
	});
});

describe("assertSlotDatabase", () => {
	test("accepts the slot's own database", () => {
		expect(() => assertSlotDatabase(2, "sinwy_slot2")).not.toThrow();
	});

	test.each([
		"bunapp",
		"sinwy_slot1",
		"sinwy_slot3",
		"sinwy_slot2_test",
		"sinwy_slot20",
		"Sinwy_slot2",
		"sinwy_slot2 ",
		'"sinwy_slot2"',
		"postgres",
		"",
	])("refuses %p for slot 2", (name) => {
		expect(() => assertSlotDatabase(2, name)).toThrow();
	});

	test("refuses slot 0's database even when asked for slot 0", () => {
		expect(() => assertSlotDatabase(0, "sinwy_slot0")).toThrow();
	});
});

describe("slotConfig", () => {
	test.each([
		[1, 3100, 3101],
		[2, 3200, 3201],
		[3, 3300, 3301],
	])("slot %i serves on %i and %i", (slot, webPort, backendPort) => {
		const config = slotConfig(slot, "/home/me");
		expect(config.webPort).toBe(webPort);
		expect(config.backendPort).toBe(backendPort);
		expect(config.leaseFile).toBe(`/home/me/.config/sinwy/slot${slot}/lease`);
		expect(config.env).toEqual({
			SINWY_SLOT: String(slot),
			WEB_PORT: String(webPort),
			PORT: String(backendPort),
			WEB_URL: `http://localhost:${webPort}`,
			WEB_APP_URL: `http://localhost:${webPort}`,
			BETTER_AUTH_URL: `http://localhost:${webPort}`,
			BACKEND_URL: `http://localhost:${backendPort}`,
			POSTGRES_DB: `sinwy_slot${slot}`,
			POSTGRES_TEST_DB: `sinwy_slot${slot}_test`,
			PGSERVICEFILE: `/home/me/.config/sinwy/slot${slot}/pg_service.conf`,
			PLAYWRIGHT_CLI_SESSION: `slot${slot}`,
			STORAGE_LOCAL_DIR: ".storage",
			EMAIL_OUTBOX_DIR: ".emails",
			SEED_EMAIL_BASE: "seed@seed-scenario.test",
		});
	});

	test("the test database name passes the backend's test-db pattern", () => {
		expect(slotConfig(1).env.POSTGRES_TEST_DB).toMatch(
			/^[a-z][a-z0-9_]*_test$/,
		);
	});

	test.each([0, 4])("refuses slot %i", (slot) => {
		expect(() => slotConfig(slot)).toThrow();
	});
});

describe("checkWorktree", () => {
	const repoCommonDir = "/repos/Sinwy/.git";

	test("returns the main checkout for a linked worktree", () => {
		expect(
			checkWorktree({
				path: "/repos/Sinwy-worktrees/12-fix",
				toplevel: "/repos/Sinwy-worktrees/12-fix",
				commonDir: repoCommonDir,
				repoCommonDir,
			}),
		).toBe("/repos/Sinwy");
	});

	test.each([
		"/repos/Sinwy",
		"/repos/Sinwy/",
		"/repos/Sinwy-worktrees/../Sinwy",
	])("refuses the main checkout as %p", (path) => {
		expect(() =>
			checkWorktree({
				path,
				toplevel: "/repos/Sinwy",
				commonDir: repoCommonDir,
				repoCommonDir,
			}),
		).toThrow(/main checkout/);
	});

	test("refuses a subdirectory of a worktree", () => {
		expect(() =>
			checkWorktree({
				path: "/repos/Sinwy-worktrees/12-fix/Sinwy.Backend",
				toplevel: "/repos/Sinwy-worktrees/12-fix",
				commonDir: repoCommonDir,
				repoCommonDir,
			}),
		).toThrow();
	});

	test("refuses another repository's worktree", () => {
		expect(() =>
			checkWorktree({
				path: "/repos/Other",
				toplevel: "/repos/Other",
				commonDir: "/repos/Other/.git",
				repoCommonDir,
			}),
		).toThrow();
	});
});

describe("listenerPids", () => {
	const ss = [
		'LISTEN 0      512        127.0.0.1:3100  0.0.0.0:* users:(("bun",pid=101,fd=20))',
		'LISTEN 0      512            [::1]:3100     [::]:* users:(("bun",pid=101,fd=21))',
		'LISTEN 0      512                *:3101        *:* users:(("bun",pid=102,fd=9),("bun",pid=103,fd=9))',
		'LISTEN 0      512        127.0.0.1:3000  0.0.0.0:* users:(("bun",pid=200,fd=20))',
		'LISTEN 0      512        127.0.0.1:31000 0.0.0.0:* users:(("bun",pid=300,fd=20))',
		"LISTEN 0      4096       127.0.0.1:3101  0.0.0.0:*",
		"",
	].join("\n");

	test("finds every process on the slot's ports and nothing else", () => {
		expect(listenerPids(ss, [3100, 3101]).sort()).toEqual([101, 102, 103]);
	});

	test("finds nothing when the ports are free", () => {
		expect(listenerPids(ss, [3200, 3201])).toEqual([]);
	});
});

describe("insideWorktree", () => {
	const worktrees = [
		"/repos/Sinwy-worktrees/7-a",
		"/repos/Sinwy-worktrees/8-b",
	];

	test.each([
		"/repos/Sinwy-worktrees/7-a",
		"/repos/Sinwy-worktrees/8-b/Sinwy.WebFrontend",
	])("accepts a process in %s", (cwd) => {
		expect(insideWorktree(cwd, worktrees)).toBe(true);
	});

	test.each([
		"/repos/Sinwy",
		"/repos/Sinwy-worktrees/7-ab",
		"/repos/Sinwy-worktrees/7-a (deleted)",
		"/home/user/other-app",
		"unknown",
	])("refuses a process in %s", (cwd) => {
		expect(insideWorktree(cwd, worktrees)).toBe(false);
	});
});

describe("withSlotEnv", () => {
	test("keeps other keys and other env vars, and overrides the slot's", () => {
		const existing = JSON.stringify({
			permissions: { allow: ["Bash(ls)"] },
			env: { KEEP: "1", WEB_PORT: "3000" },
		});
		expect(JSON.parse(withSlotEnv(existing, { WEB_PORT: "3100" }))).toEqual({
			permissions: { allow: ["Bash(ls)"] },
			env: { KEEP: "1", WEB_PORT: "3100" },
		});
	});

	test("starts a new file", () => {
		expect(JSON.parse(withSlotEnv("", { PORT: "3101" }))).toEqual({
			env: { PORT: "3101" },
		});
	});
});
