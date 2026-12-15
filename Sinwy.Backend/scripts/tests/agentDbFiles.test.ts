import { expect, test } from "bun:test";
import {
	joinBlocks,
	passEntry,
	withoutPassEntries,
	withoutSections,
} from "../agentDbFiles";

const server = { host: "localhost", port: 5432 };
const roles = ["sinwy_agent_ro", "sinwy_agent_rw"];

test("rewriting the pass file keeps other users and replaces the agent roles' old lines", () => {
	const existing = [
		"localhost:5432:sinwy:postgres:owner-secret",
		"localhost:5432:sinwy:sinwy_agent_ro:old-ro",
		"localhost:5432:sinwy_slot1:sinwy_agent_rw:old-rw",
		"localhost:5432:*:sinwy_agent_ro:older-ro",
		"db.example.com:5432:sinwy:sinwy_agent_ro:remote-ro",
		"localhost:5433:sinwy:sinwy_agent_rw:other-port-rw",
	].join("\n");

	const rewritten = joinBlocks("\n", [
		withoutPassEntries(existing, server, roles),
		passEntry(server, "sinwy_agent_ro", "new-ro"),
		passEntry(server, "sinwy_agent_rw", "new-rw"),
	]);

	expect(rewritten).toBe(
		`${[
			"localhost:5432:sinwy:postgres:owner-secret",
			"db.example.com:5432:sinwy:sinwy_agent_ro:remote-ro",
			"localhost:5433:sinwy:sinwy_agent_rw:other-port-rw",
			"localhost:5432:*:sinwy_agent_ro:new-ro",
			"localhost:5432:*:sinwy_agent_rw:new-rw",
		].join("\n")}\n`,
	);
});

test("a pass file with only agent lines leaves just the new ones", () => {
	const existing = "localhost:5432:sinwy:sinwy_agent_ro:old\n";
	expect(
		joinBlocks("\n", [
			withoutPassEntries(existing, server, roles),
			passEntry(server, "sinwy_agent_ro", "new"),
		]),
	).toBe("localhost:5432:*:sinwy_agent_ro:new\n");
});

test("rewriting the service file replaces only the named sections", () => {
	const existing = [
		"[other]",
		"host=elsewhere",
		"",
		"[sinwy_ro]",
		"dbname=sinwy",
		"",
		"[after]",
		"dbname=kept",
	].join("\n");

	expect(withoutSections(existing, ["sinwy_ro", "sinwy_rw"])).toBe(
		["[other]", "host=elsewhere", "", "[after]", "dbname=kept"].join("\n"),
	);
});
