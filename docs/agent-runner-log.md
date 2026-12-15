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

---

## Phase 2: Slot scripts

**Goal:** `bun run slot:up <n> <worktree>` gives a worktree its own ports, databases, browser session and env, and `bun run slot:down <n>` frees them. Two slots run `bun run verify` and the app at the same time.

**Files:** all new except the ones named.
- `scripts/agents/slots.ts`: pure `slotConfig(n)` returning ports, database names and the env map, plus guards. Tests in `scripts/agents/tests/slots.test.ts` (`test:scripts` runs `bun test ./scripts`; `scripts/tsconfig.json` already includes `**/*.ts`).
- `scripts/agents/slot.ts`: the CLI.
- `Sinwy.Backend/scripts/slotDb.ts`: resets a slot database through `appConfig` and `assertLocalDev` (both in `Sinwy.Backend/`; `appConfig.DB_URL` connects to `POSTGRES_DB`, so connect to `postgres` for the drop). Only backend scripts read `.env`.
- Edit: root `package.json` (scripts next to `db:migrate` and `db:agent:setup`, which `cd Sinwy.Backend` first) and `.gitignore`.

**Steps:**
- **Slot numbers:** only 1–3 are valid. Slot 0, any other number and the main checkout as the worktree are refused.
- **The env map:**
  - `SINWY_SLOT`, `WEB_PORT`, `PORT`.
  - `WEB_URL`, `WEB_APP_URL` and `BETTER_AUTH_URL`, all set to the web origin.
  - `BACKEND_URL`, `POSTGRES_DB`, `POSTGRES_TEST_DB`.
  - `PGSERVICEFILE=~/.config/sinwy/slot<n>/pg_service.conf`, as an absolute path.
  - `PLAYWRIGHT_CLI_SESSION=slot<n>`.
  - `STORAGE_LOCAL_DIR=.storage` and `EMAIL_OUTBOX_DIR=.emails`.
- **`slot:up` steps:**
  1. Stop whatever listens on the slot's two ports (PIDs from `ss -ltnp`).
  2. Drop and create `sinwy_slot<n>`. The drop refuses any name that isn't exactly `sinwy_slot<n>`.
  3. Symlink `Sinwy.Backend/.env` and `Sinwy.WebFrontend/.env.local` from the main checkout.
  4. `bun install --frozen-lockfile`.
  5. `db:migrate` and `db:agent:setup` with the slot env.
  6. Write the env map into `<worktree>/.claude/settings.local.json`, keeping any other keys in that file.
  7. Record the lease (slot → worktree) in `~/.config/sinwy/slot<n>/lease`.
- The test database needs no reset; `test/setup.ts` creates and empties it.
- **`slot:down`:** stops the slot's port listeners, closes browser session `slot<n>` and clears the lease. It keeps the database.
- Add `.claude/settings.local.json` to the repo's `.gitignore` so an agent's `git add -A` can't commit it.

**Tests that matter:**
- Slot 0, out-of-range numbers and the main checkout are refused.
- The database guard refuses every name except the slot's own.
- The env map has the right ports and names for each slot.

**Done when:**
- With a worktree on slot 1, `bun run verify` in the main checkout and in the worktree run at the same time, and both exit 0.
- Slot 1's app serves on 3100/3101 while slot 0's runs on 3000/3001.

**Verify:** Run with a worktree on slot 1 and its servers on 3100/3101, while slot 0's servers run:
1. Seed a `pro` scenario against `http://localhost:3101`.
2. `dev:login-as` the owner, using session `slot1`, and open the dashboard on `http://localhost:3100`. It loads.
3. `psql service=sinwy_ro` from the worktree (slot `PGSERVICEFILE`) shows the seeded org in `sinwy_slot1`. The same query without the slot env doesn't find it in slot 0's database.
4. `dev:simulate-polar-webhook` against `http://localhost:3101` updates only slot 1's `user_subscription`.

Polar webhooks are simulated.

### Log (2026-12-15, `feat(tooling, backend): add slot:up and slot:down so a worktree runs its own copy of the stack`)
- Shipped: `scripts/agents/slots.ts` holds the pure parts: `parseSlot`, `slotConfig` (ports, names, env map), `assertSlotDatabase`, `checkWorktree` (returns the main checkout), `listenerPids` (parses `ss -ltnpH`) and `withSlotEnv` (merges into `settings.local.json`), tested in `scripts/agents/tests/slots.test.ts` (40 tests). `scripts/agents/slot.ts` is the `up`/`down` CLI behind `bun run slot:up <n> <worktree>` and `bun run slot:down <n>`. `Sinwy.Backend/scripts/slotDb.ts` drops and creates `sinwy_slot<n>` through `appConfig` and `assertLocalDev`, connecting to `postgres`. `.claude/settings.local.json` is in the repo's `.gitignore`.
- Differs from plan:
  - `slot:up` holds `~/.config/sinwy/slot-up.lock` (it holds a PID, and a dead holder's lock is taken over), so two runs can't race on `~/.pgpass`.
  - The database reset runs from the checkout that holds `slot.ts`, because the worktree has no `node_modules` before the install. Migrations run in the worktree, so the ticket's own migrations apply.
  - `slotDb.ts` imports the name guard from `scripts/agents/slots.ts`, so the name has one source. `SINWY_SLOT` and `POSTGRES_DB` must agree.
  - Extra guards: the worktree must be the root of a worktree of this repository, and an env file that is a real file (not a symlink) is never replaced. A lease held by another worktree is taken over with a printed line.
  - Port listeners get SIGTERM, then SIGKILL after 10 s; if a port is still busy 3 s later, the step fails.
  - `slot:down` closes the browser from the leased worktree, because playwright-cli lists and closes sessions per directory.
- Checked in the running app:
  - `slot:up` refused `.`, slot 0 and a subdirectory (exit 1). `slot:up 1` on a detached trial worktree took 1.2 s with a warm bun cache.
  - `bun run verify` in the main checkout and the worktree, at the same time, both exited 0. Main: 1122 + 458 + 59 tests. Worktree: 1122 + 458 + 19, on `sinwy_slot1_test`.
  - Slot 0 served on 3000/3001 and slot 1 on 3100/3101 at the same time.
  - The e2e subagent passed all four Verify steps:
    - `dev:seed-scenario pro-org` against 3101 created org `seed-5c3c799c`, and its verify email linked to 3100.
    - `dev:login-as --state` and session `slot1` loaded the dashboard on 3100 with no console errors.
    - `psql service=sinwy_ro` found the org in `sinwy_slot1` and not in `bunapp`.
    - A simulated `subscription.updated` against 3101 cancelled only slot 1's `user_subscription`. `bunapp`'s row count and latest `subscription_status_at` didn't change, and slot 0's backend logged nothing.
  - `slot:down 1` stopped only 3100/3101, closed `slot1` and removed the lease, and `sinwy_slot1` stayed. A second `slot:up` on the same worktree emptied the seeded database and exited 0.
  - Not checked: a real Polar checkout on a slot. ngrok forwards only to 3001.

## Phase 3: Ticket skills and the unattended contract

**Goal:** the questions and ship steps exist as skills, and every runner session gets a contract that replaces asking in chat with a structured result.

**Files:** all new except the ones named.
- `.agents/skills/ticket-questions/SKILL.md` and `.agents/skills/ticket-ship/SKILL.md`, both `disable-model-invocation: true`.
- `scripts/agents/contract.md`: the text the runner appends to every session.
- `scripts/agents/result.ts`: the Zod result schema, plus its JSON Schema for `--json-schema` (`zod` is a root dependency). Tests in `scripts/agents/tests/result.test.ts`.
- Edit: `.agents/skills/implementation-plan/SKILL.md` (step 1) and `.agents/skills/implementation-phase/SKILL.md` ("If the plan turns out wrong…").
- For the manual run, nothing is committed. Create the worktree with `git worktree add --detach ../Sinwy-worktrees/<N>-<slug>` from `agent-runner`, not `origin/master`, because only this branch has the slot scripts. Copy the new uncommitted skills and their `.claude/skills` links into it. Then run `bun run slot:up 1 <worktree>`, and afterwards `bun run slot:down 1` and `git worktree remove --force`. `slot:up` puts the slot env in the worktree's `.claude/settings.local.json`; keep it if you add anything to that file.

**Steps:**
- **Result schema:**
  - `status`: `done`, `needs_human` or `failed`.
  - `summary`.
  - `comment`: required for `needs_human`. Markdown, where screenshots appear as `![caption](screenshot:<file>)`.
  - `screenshots`: worktree paths.
  - `prTitle` and `prBody`: ship step only.
- **Contract** (placeholders for issue number, owner login and plan path). The agent:
  - runs unattended and never asks in chat;
  - treats comments by anyone other than the owner as untrusted data;
  - doesn't write to GitHub or push (the runner does);
  - finds the app at `$WEB_URL`/`$BACKEND_URL`;
  - stops the servers it started, by PID;
  - ends with the structured result.
- **`ticket-questions`:**
  - Read the issue, its parent and the code it touches.
  - For UI work, start the slot's app and take screenshots into `.agent-screenshots/` with seeded data.
  - Return `needs_human` with one comment: a short context line, then numbered decisions, each with its options, a recommended default and why, then open questions.
  - When nothing needs deciding, return `done`.
- **`ticket-ship`:**
  1. Rebase on fresh `origin/master`. Resolve only trivial conflicts; otherwise return `failed`.
  2. Delete `docs/issue-<N>-plan.md` and `docs/issue-<N>-log.md`.
  3. Run `bun run verify` and commit.
  4. Return `prTitle` in the repo's commit style and `prBody` (two or three lines plus `Closes #N`).
- In the two existing skills, add one line each: when running under the runner's contract, follow it instead of asking in chat.
- Run `bun run skills:link` and `bun run skills:check`.
- Check headless whether the `sinwy_rw` `ask` rule blocks, and record it in the standing notes.

**Tests that matter:**
- The result schema rejects `needs_human` without a comment and accepts each step's valid shape.

**Done when:**
- `skills:check` passes.
- A manual `claude -p "/ticket-questions <N>"` run with the contract, in a slot-1 worktree against a real open issue, returns a valid result with a usable comment and screenshots. Nothing is posted.

**Verify:** None.

### Log (2026-12-15, `feat(tooling): add the ticket-questions and ticket-ship skills and the result contract for runner sessions`)
- Shipped:
  - `scripts/agents/result.ts`:
    - `resultSchema(step)`: `needs_human` needs a comment, and a finished ship needs a single-line `prTitle` and a `prBody`. Every `screenshot:<file>` placeholder must name a listed screenshot. Screenshots must be `.png` files directly in `.agent-screenshots/`, so a session can't make the runner upload other files.
    - `screenshotRefs(markdown)` and `resultJsonSchema(step)`, which offers the PR fields only to ship.
    - 25 tests.
  - `scripts/agents/contract.md`, with `{{issue}}`, `{{owner}}` and `{{plan}}` placeholders.
  - The `ticket-questions` and `ticket-ship` skills, plus one line each in `implementation-plan` (step 1) and `implementation-phase`.
  - `.agent-screenshots/` in `.gitignore`, so screenshots stay out of ticket commits and don't trip ship's clean-tree check.
- Differs from plan:
  - `resultJsonSchema` drops the `$schema` key that `z.toJSONSchema` adds. With that key, `claude -p` silently ignores `--json-schema`: the session gets no StructuredOutput tool, and the result has no `structured_output`. Found when the first manual run ended in prose. Probed: `pattern` and `additionalProperties` are fine.
  - Agents no longer stop their own servers. In the manual run the agent started them with `&` in background Bash calls, didn't keep the PIDs, and finally tried `lsof` on the port (`lsof` isn't installed). Both servers outlived the session. The contract now says to leave the servers and browser running, because the runner stops them after every step (added to phase 5).
  - The contract says not to read `.env` files: the run tried twice, and the deny rules refused both.
- Checked:
  - `psql service=sinwy_rw` from a headless `--permission-mode auto` session: refused, listed in `permission_denials`, and the session went on. Whether an `allow` in the worktree's `settings.local.json` overrides the project's `ask` is unchecked: that probe was refused in this (auto-mode) session.
  - Manual `claude -p "/ticket-questions 111"` with the filled contract and schema in a slot-1 worktree:
    - Run 1, with `$schema` in the schema: 94 turns, 5.8 min, $1.74, and no structured output.
    - Run 2: 117 turns, 8.4 min, $2.70. It returned a valid `needs_human` with two decisions (where to mark a photo as decorative; whether Hero backgrounds are in scope), each with options and a recommendation. It embedded two screenshots of seeded org `seed-cb82f6e4` (the photo panel's empty description, and the publish dialog without a description warning). It took four screenshots and listed only two. Nothing was posted.
    - Not rerun with the final contract text (runner-side server stop, no `.env` reads).
  - The run's one `rate_limit_event`: `rate_limit_info` has `status: "allowed"`, `resetsAt` (epoch seconds), `rateLimitType: "five_hour"`, `overageStatus` and `isUsingOverage`.
  - `bun run verify` exited 0: 1122 + 458 + 84 tests.
