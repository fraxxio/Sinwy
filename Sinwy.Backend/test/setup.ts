import { afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SQL } from "bun";
import { config } from "dotenv";

// Force the test database, storage and email outbox dirs BEFORE any app module loads appConfig —
// integration tests truncate tables and write files, and must never touch dev data.
const testDbName = process.env["POSTGRES_TEST_DB"] ?? "sinwy_test";
if (!/^[a-z][a-z0-9_]*_test$/.test(testDbName))
	throw new Error(
		`POSTGRES_TEST_DB must be a lowercase name ending in _test, got "${testDbName}"`,
	);
process.env["POSTGRES_DB"] = testDbName;
process.env["STORAGE_LOCAL_DIR"] = mkdtempSync(
	join(tmpdir(), "sinwy-storage-"),
);
process.env["EMAIL_OUTBOX_DIR"] = mkdtempSync(join(tmpdir(), "sinwy-emails-"));
// registered in the preload, so it runs once, after all test files
afterAll(() => {
	for (const dir of [
		process.env["STORAGE_LOCAL_DIR"],
		process.env["EMAIL_OUTBOX_DIR"],
	])
		if (dir) rmSync(dir, { recursive: true, force: true });
});

// dotenv never overrides already-set vars, so POSTGRES_DB stays the test database
config({ path: join(import.meta.dir, "../.env") });

const {
	POSTGRES_USER,
	POSTGRES_PASSWORD,
	POSTGRES_HOST = "localhost",
	POSTGRES_PORT = "5432",
} = process.env;

const serverUrl = `postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}`;

// create the test DB if missing (CREATE DATABASE has no IF NOT EXISTS)
const admin = new SQL(`${serverUrl}/postgres`);
await admin.unsafe(`CREATE DATABASE ${testDbName}`).catch((e) => {
	if (e.errno !== "42P04") throw e; // 42P04 = duplicate_database
});
await admin.close();

// start from an empty schema: leftover rows make drizzle-kit push prompt for
// data-loss confirmation, which it cannot do without a TTY yet still exits 0
const testDb = new SQL(`${serverUrl}/${testDbName}`);
await testDb.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
await testDb.close();

// push current schema into the test DB
const push = Bun.spawnSync(["bun", "x", "drizzle-kit", "push", "--force"], {
	cwd: join(import.meta.dir, ".."),
	env: process.env,
	stdout: "inherit",
	stderr: "inherit",
});
if (push.exitCode !== 0) throw new Error("drizzle-kit push failed");
