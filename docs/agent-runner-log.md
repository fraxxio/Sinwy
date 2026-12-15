# Agent runner log

Finished phases of [agent-runner-plan.md](agent-runner-plan.md).

## Phase 1: Slot-aware stack

**Goal:** the app, the tests and `psql` can be pointed at another port and database through env alone, and with no env set everything behaves as today.

**Files:**
- `Sinwy.WebFrontend/vite.config.ts` (`server`), `Sinwy.WebFrontend/src/shared/lib/appConfig.ts` (`configSchema`), `Sinwy.WebFrontend/package.json` (`start`, `dev`).
- `Sinwy.Backend/test/setup.ts` (line 10).
- `Sinwy.Backend/scripts/setupAgentDb.ts` (`serviceFilePath`, `passFilePath`, `withoutPassEntries`, the pass entry built in the role loop).
- Skill docs with hard-coded URLs: `.agents/skills/e2e-test/SKILL.md` (lines 14–15, 49), `references/app-map.md` (line 3), `references/login-as.md` (lines 15, 18, 26). The example output in `references/last-email.md` and `playwright-cli/references/pr-attachments.md` can stay.

**Steps:**
- The web port comes from `WEB_PORT` (default 3000) through the frontend `appConfig`, with `strictPort: true`. Drop `--port 3000` from both scripts.
- The backend test database name comes from `POSTGRES_TEST_DB` (default `sinwy_test`).
- `setupAgentDb.ts`:
  - Write the service file to `PGSERVICEFILE` when it's set, creating its directory, otherwise to `~/.pg_service.conf`.
  - Write pass entries with `*` as the database, so one line per role serves every slot database, and remove the old per-database lines for those roles.
  - Grants and default privileges keep running against `appConfig.POSTGRES_DB`, which the slot overrides.
- In the skill docs, write the URLs as `${WEB_URL:-http://localhost:3000}` and `${BACKEND_URL:-http://localhost:3001}`.
- Add rules to the e2e-test skill:
  - Never run `playwright-cli close-all`, `kill-all`, or `delete-data` without `-s`.
  - Stop only servers you started, by PID; never `pkill` by name.

**Tests that matter:**
- Rewriting the pass file keeps other users' lines and replaces the agent roles' old lines. Move the pure helpers into a small module if a test needs them.

**Done when:**
- With no new env set, `bun run verify` passes and the stack runs on 3000/3001 as before.
- With `WEB_PORT=3100`, a second Vite instance refuses a taken port instead of moving.

**Verify:** In slot 0 (no slot env), check that the defaults still work:
1. Start the backend and the web app.
2. Seed a `pro` scenario.
3. `dev:login-as` the owner and open the dashboard on `http://localhost:3000`. It loads with the seeded org.
4. `psql service=sinwy_ro` shows the seeded rows.

Nothing is simulated.

### Log (2026-12-15, `feat(web, backend): let the web port, test database and psql service file come from env`)
- Shipped: `WEB_PORT` in the frontend `appConfig` drives Vite's `server.port` with `strictPort: true`, and `--port 3000` is gone from `start`/`dev`. `test/setup.ts` takes `POSTGRES_TEST_DB` (default `sinwy_test`) and refuses names that don't end in `_test`, since it drops that database's schema. `setupAgentDb.ts` writes the service file to `PGSERVICEFILE` when set, creating its directory, and writes one `host:port:*:role:password` pass line per role. The pure helpers moved to `Sinwy.Backend/scripts/agentDbFiles.ts`, tested in `scripts/tests/agentDbFiles.test.ts`. The e2e-test skill docs use `${WEB_URL:-…}`/`${BACKEND_URL:-…}`, and its clean-up step bans `close-all`/`kill-all`/`delete-data` without `-s` and `pkill` by name.
- Differs from plan: the `_test` suffix guard on `POSTGRES_TEST_DB` is new; it stops a wrong value from wiping a dev database. The old pass lines are removed for the agent roles on the same host and port whatever their database, which also drops an earlier `*` line. The devtools port check planned for phase 2 was done here: with 4206 taken, a second Vite took a random port (44011) with no error and served 200.
- Checked in the running app: a Vite on `WEB_PORT=3100` served, and a second one on 3100 exited 1 with `Port 3100 is already in use`. With no slot env, `db:agent:setup` replaced the old `bunapp` pass lines with `*` lines (mode 600). The e2e subagent then seeded `pro-org` (org `seed-4adae972`), logged in the owner with `dev:login-as`, and the dashboard on `http://localhost:3000` loaded with the seeded org. `psql service=sinwy_ro` returned the org, owner and active Professional subscription. There were no console or log errors. `bun run verify` first failed in this VS Code session because `sharp` couldn't load `libstdc++` (414 cascading failures). With `LD_LIBRARY_PATH="$NIX_LD_LIBRARY_PATH:…"` it exited 0 (1122 + 458 + 19 tests).
