# Issue 132: Add --help to bun run dev:seed-scenario

Adds a `--help` flag to the `seedScenario.ts` CLI so developers can print usage without running anything or triggering the local-dev guard. When `--help` is passed, the script prints the usage line and exits 0 — no side effects.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-132-log.md](issue-132-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Add --help flag to seedScenario CLI | – | done | feat(backend): add --help flag to dev:seed-scenario CLI |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Print usage then exit 0.** When `--help` is passed, print the existing usage line from the error handler and exit with code 0 (not 1).
- **Check before assertLocalDev.** The `--help` check must come before `assertLocalDev("seed data")` so it works outside a local-dev environment.

## Standing notes

Verified facts and gotchas the remaining phases rely on.

- The usage line is already defined in the error branch on line 352–355 of `Sinwy.Backend/scripts/dev/seedScenario.ts`: `` `Usage: bun run dev:seed-scenario <${scenarios.join("|")}> [--staff <n>] [--url <backend url>]` ``
- `parseArgs` is already imported from `"node:util"` at line 1.
- `assertLocalDev` is called on line 335, before `parseArgs` — the fix inverts this order: parse first, check help, then guard.
- `scenarios` is exported from the same file (line 16); it is in scope for the usage string.

---

## Phase 1: Add --help flag to seedScenario CLI

**Goal:** `bun run dev:seed-scenario --help` prints the usage line and exits 0 without hitting the local-dev guard.

**Files:**
- `Sinwy.Backend/scripts/dev/seedScenario.ts` — the `if (import.meta.main)` block, lines 334–386; specifically lines 335–356.

**Steps:**
- Move the `parseArgs` call to before `assertLocalDev`. Add `help: { type: "boolean" }` to the options object.
- After `parseArgs`, check `if (values.help)`: print the usage line (the same string already used in the error branch) to stdout with `console.log`, then `process.exit(0)`.
- Call `assertLocalDev("seed data")` after the help check, so it only fires when actually seeding.
- Leave the rest of the block unchanged.

**Tests that matter:**
- `--help` exits 0 and prints the usage line (not 1, not an error message).
- Running without `--help` and without a valid scenario still exits 1 with the usage line on stderr.
- `assertLocalDev` is not called when `--help` is passed.

**Done when:**
- `bun run dev:seed-scenario --help` exits 0 and prints the usage line.
- `bun run verify` exits 0.

**Verify:** None — this is a CLI-only change with no user flow in the app.
