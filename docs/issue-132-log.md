# Issue 132: Log

Plan: [issue-132-plan.md](issue-132-plan.md)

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

### Log (2026-12-16, `feat(backend): add --help flag to dev:seed-scenario CLI`)
- Shipped: moved `parseArgs` before `assertLocalDev`, added `help: { type: "boolean" }` option, inserted `if (values.help)` guard that prints the usage line to stdout and exits 0.
- Differs from plan: none.
- Checked in the running app: ran `bun run dev:seed-scenario --help` directly — printed the usage line, exited 0. `bun run verify` exited 0, all 6 steps passed.
