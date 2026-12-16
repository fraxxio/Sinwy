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

## Phase 4: Runner core: GitHub and decisions

**Goal:** given a parent issue, the runner can read every ticket's state and decide the next action for each, with the decision logic tested without GitHub or Claude.

**Files:** all new.
- `scripts/agents/github.ts`, a `gh` adapter:
  - list sub-issues (paginated), with labels and open blockers;
  - list comments; add and remove labels; post a comment;
  - ensure the labels exist;
  - upload a screenshot to `agent-assets`, creating the orphan branch if it's missing;
  - create a PR with a label.
- `scripts/agents/decide.ts` (pure), `scripts/agents/plan.ts` (`remainingPhases(planMarkdown)`), and their tests.
- Read: `scripts/agents/result.ts`. Transitions take a `StepResult` (`steps` names the four steps), and `screenshotRefs(comment)` lists the placeholders to replace. Screenshot paths are already limited to `.agent-screenshots/*.png`. The Status table format to parse is in `.agents/skills/implementation-plan/assets/plan-template.md` and at the top of this plan.

**Steps:**
- **Ticket states:**
  - Skipped: closed, or labelled `agent:skip`, `agent:pr-open`, `agent:failed` or `agent:needs-human`.
  - No agent label: waits for the questions slot. Blockers don't matter here.
  - `agent:answered`: waits for a build slot and for its blockers to close.
  - A running label (`asking`, `planning`, `building`, `shipping`) found at start: resume in the same kind of slot.
- **Build step** comes from the worktree: no plan file means plan, `todo` phases left means phase, none left means ship.
- **Priority:** tickets already building, then answered tickets, then the parent's order.
- **Exit** when every open sub-issue is skipped, `pr-open` or `failed`, and nothing is running.
- **Result → transition:**
  - `done` moves to the next step.
  - `needs_human` posts the comment, sets `agent:needs-human` and frees the slot.
  - `failed` sets `agent:failed`, comments and frees the slot.
  - A successful ship sets `agent:pr-open`.
- Before posting a comment, replace each screenshot placeholder with its uploaded URL.

**Tests that matter:**
- A blocked ticket is never built, but its questions run.
- `agent:skip` tickets are never touched.
- The slot limits are never exceeded.
- A restart resumes running labels.
- `remainingPhases` reads the real plan Status table format.

**Done when:**
- The decision tests pass.
- A dry run (`--dry-run`) against #73 prints a plausible action per ticket without writing anything.

**Verify:** None.

### Log (2026-12-15, `feat(tooling): add the agent runner's GitHub adapter and the ticket decision logic, with a dry run`)
- Shipped:
  - `scripts/agents/plan.ts`: `planPath(issue)`, `remainingPhases(md)` (the Status table's `todo` rows; throws without a table) and `buildStep(md)`. An unreadable table gives `phase`, so the phase skill reads the plan and fails itself rather than the runner shipping an unbuilt ticket.
  - `scripts/agents/decide.ts` (pure):
    - `decide({ tickets, leases, paused })` returns one decision per ticket (`ignore`, `finished`, `wait`, `running`, `start` with slot, step and `resumed`, `release`) and `exit`.
    - A `Lease` is `{ slot, issue, busy }`. After a build step ends `done`, the runner keeps the lease idle; the next `decide` starts the ticket's next step in the same slot. An idle lease is released when the ticket gets a stop label, is closed, gains an open blocker, or left the parent; an idle questions-slot lease is always released.
    - `transition({ issue, step, result, logPath, planBefore, planAfter })` returns the outcome, the label to set, the comment (with screenshots), the PR and whether the slot is kept.
    - `labelChange(current, target)`, `labelDefinitions`, `stepLabel`, `agentComment`, `replaceScreenshots`, `withCloses`.
  - `scripts/agents/github.ts`: `createGithub(gh)` over an injectable `gh` runner, with `listTickets`, `listComments`, `changeLabels`, `postComment`, `ensureLabels`, `uploadScreenshot`, `createPr` and `currentUser`.
  - `scripts/agents/worktrees.ts` (`findWorktree`, `readPlan`) and `scripts/agents/runner.ts` with only `--dry-run`, plus the `agents` script in `package.json`.
  - 57 tests across `decide`, `plan` and `github`.
- Differs from plan:
  - `agent:needs-human` keeps the runner polling instead of counting as skipped for exit: the Decisions say it polls while tickets wait, and the phase's exit rule lists only skipped, `pr-open` and `failed`.
  - When a ticket has both `agent:answered` and `agent:needs-human` (the user added one and didn't remove the other), answered wins. `agent:failed` still wins over answered: a retry means removing `agent:failed`.
  - A resumed build label with an open blocker also waits, so a blocked ticket is never built.
  - The transition fails a `done` plan step that left no plan file, and a `done` phase step that didn't lower the count of `todo` phases, so a runner can't loop on the same phase.
  - Screenshot URLs use the upload's commit SHA instead of the branch, so re-uploading `<issue>/<file>.png` in a later round doesn't change older comments.
  - `withCloses` appends `Closes #N` when the agent's PR body lacks it.
  - `runner.ts`, `worktrees.ts` and the `agents` script were phase 5 files; the dry run needed them now.
- Checked:
  - `bun run agents 73 --dry-run`: 20 closed tickets skipped, #109 would start questions in slot 3, the other 7 open tickets wait for the questions slot. Only GET requests. Without `--dry-run` it exits 1.
  - `gh api` exits non-zero on 404 and prints `(HTTP 404)` on stderr; `GhError.status` reads it. `--paginate --jq '.[]'` gives one JSON object per line.
  - `agent-assets` doesn't exist yet and none of the runner labels exist. CI runs only on PRs and pushes to `master`, so the orphan branch triggers nothing.
  - `bun run verify` exited 0 (with `LD_LIBRARY_PATH` for `sharp`): 1122 + 458 + 140 tests.
  - Not run against GitHub: `uploadScreenshot`, `ensureLabels`, `changeLabels`, `postComment` and `createPr` (they write). Phase 5's first real run is their first check.

## Phase 5: Runner sessions, slots and loop

**Goal:** `bun run agents <parent>` runs the whole loop: worktrees, slot leases, one `claude -p` per step, GitHub writes, pause on usage limits, and resume after a restart.

**Files:** all new except the ones named.
- Edit: `scripts/agents/runner.ts`. It has the CLI, `--dry-run` and `describe(decision)` for console lines; add the loop.
- `scripts/agents/claude.ts`: spawn a session and parse its result.
- Edit: `scripts/agents/worktrees.ts`. It has `repoRoot`, `worktreesRoot`, `findWorktree(issue)` and `readPlan`; add create and remove.
- Edit: `.gitignore` (`.agent-runs/`). The `agents` script is already in `package.json`.
- Edit: `scripts/agents/slot.ts`, to export a stop of the slot's servers and browser that keeps the lease. `stopListeners` and the browser close inside `down` already do this.
- Read: `scripts/agents/decide.ts` (`decide`, `transition`, `labelChange`, `stepLabel`, `replaceScreenshots`), `scripts/agents/github.ts` (`createGithub`), `scripts/agents/result.ts` (`resultSchema`, `resultJsonSchema`) and `scripts/agents/contract.md`.

**Steps:**
- **Session command:** `claude -p <prompt>` run in the worktree with:
  - `--permission-mode auto`;
  - `--output-format stream-json --verbose`, logged to `.agent-runs/<issue>/<timestamp>-<step>.jsonl` in the main checkout;
  - `--json-schema`;
  - `--append-system-prompt` with the filled contract;
  - `--session-id` from the runner, saved in `.agent-runs/state.json`.
- **State:** `.agent-runs/state.json` also records, per ticket, the worktree path, branch, base and PR number, once each exists. Phase 6's cleanup uses it as the list of what the runner made.
- **Prompts per step:**
  - Questions: `/ticket-questions <N>`.
  - Plan: `/implementation-plan` for issue #N, writing `docs/issue-<N>-plan.md`, with decisions taken from the owner's comments.
  - Phase: `/implementation-phase docs/issue-<N>-plan.md`.
  - Ship: `/ticket-ship <N>`.
- **Worktrees:** branch `<N>-<slug>` from fresh `origin/master`. Removal refuses the main checkout and dirty worktrees. Phase 6 decides when to remove them.
- **Slots:** a ticket runs `slot:up` when it takes a slot and `slot:down` when it frees it. After every step, stop the slot's servers and browser and keep the lease (the contract tells agents to leave them running).
- **Child env:** add `$NIX_LD_LIBRARY_PATH` to the child's `LD_LIBRARY_PATH`.
- **Usage limits:** find from the Claude Code docs what a usage-limit stop looks like in `rate_limit_event` and the result. Don't trigger one. Pause all new sessions until the reset, then `--resume` the stopped session with a short "continue".
- **Stopping:** on Ctrl+C, stop the child sessions and keep the labels, so the next start resumes.
- **Step time limit:** a step over 3 hours fails.
- **Console:** print one line per transition.

**Tests that matter:**
- Worktree removal never touches the main checkout or a dirty worktree.
- Result parsing handles a missing `structured_output` as `failed`.
- A paused runner starts no new sessions.

**Done when:**
- A single ticket goes from questions to `needs-human` on a test issue with the real runner.

**Verify:** None.

### Log (2026-12-15, `feat(tooling): run the agent runner loop with claude sessions, slot leases, usage-limit pauses and resume`)
- Shipped:
  - `scripts/agents/claude.ts`: `sessionArgs` (new session with `--session-id`, or `--resume <id>` with "continue"), `parseSession` (result, usage-limit, failed, incomplete), `childEnv` (adds `$NIX_LD_LIBRARY_PATH`, drops `CLAUDECODE`) and `runSession` (tees stream-json to the log, kills at the time limit or on abort).
  - `scripts/agents/state.ts`: `.agent-runs/state.json` with per ticket `worktree`, `branch`, `base`, `adopted`, `pr` and the current `session` (id, step, slot, log, `activeMs`, `planBefore`, `started`), plus slot leases and `pausedUntil`.
  - `scripts/agents/loop.ts`: pure `tickPlan`. A lease is busy while its ticket has a session. A recorded session with no live process is resumed, unless its ticket stopped, in which case it's abandoned and `decide` releases the slot.
  - `scripts/agents/runner.ts`: the loop (60 s poll, an immediate tick after each session), `--base <ref>`, the step prompts, GitHub writes from the transition (push and PR, screenshots, comment, labels from a fresh `getIssue`), and Ctrl+C.
  - `worktrees.ts`: `branchName`, `createWorktree` (reuses an existing worktree or branch; `--no-track`), `removalRefusal` and `removeWorktree`. `slot.ts stop <n>` stops servers and browser and keeps the lease. `getIssue` in `github.ts`. `.agent-runs/` in `.gitignore`.
  - 22 new tests (`claude`, `loop`, `worktrees`).
- Differs from plan:
  - Ctrl+C and usage-limit stops share one path: the session stays in `state.json` and is resumed with `--resume <id>` and "continue" on the next tick after the reset, or on the next start. The 3-hour limit counts running time only, summed over resumes.
  - A usage-limit stop is a `rate_limit_event` with `rate_limit_info.status: "rejected"` (its `resetsAt` gives the pause), or an error result with `api_error_status` 429 or "You've hit your … limit". This is from the Claude Code docs and wasn't triggered. Without `resetsAt` the pause is 30 minutes. CLI 2.1.148 predates `autoContinueAtUsageLimit` (2.1.234+).
  - A step's labels and the slot are released at once when the transition frees it. If `slot:down` fails, the lease is dropped anyway, so a needs-human ticket can't restart in a still-leased build slot.
  - A failure to start a step (worktree, `slot:up`, labels) fails the ticket like a failed step.
  - The runner adopts a worktree it finds but didn't make, and marks it `adopted` in the state, for phase 6's guards.
- Checked:
  - Real run, `bun run agents 128 --base agent-runner`, on test parent #128 with sub-issue #129 (with the user's OK). It created the 10 labels, then the worktree from local `agent-runner`; `slot:up 3` took 2 s. The questions step took 3.3 min, 31 turns and $0.61, with no permission denials. It set `agent:asking`, then `agent:needs-human`, and posted the comment with the agent header, marker and one screenshot. The screenshot's `raw.githubusercontent.com` URL returns the PNG, and the `agent-assets` branch was created. After the step, slot 3's servers and browser were stopped, the slot freed, and the session cleared from the state.
  - SIGINT on the idle runner: "Stopped." and exit 0. A dry rerun shows #129 waiting for the owner.
  - **The screenshot shows a seeded user's email, `<owner's local part>+seed-…`, because seed emails are built from the owner's address** (`seedScenario`'s `emailBase`). The repo is public. Reported to the user.
  - Not checked: Ctrl+C during a session and its resume, a real usage-limit stop, the step time limit, and the push and PR (ship) path.
  - `bun run verify` exited 0: 1122 + 458 + 162 tests.

## Phase 6: Ticket cleanup

**Goal:** a ticket that is finished, closed or abandoned leaves nothing behind except what's worth keeping, and every kept leftover is reported with its reason. Default 11 is the policy.

**Files:**
- New: `scripts/agents/cleanup.ts`. A pure `planCleanup(facts)` that returns actions and kept items, plus the code that applies them.
- Edit:
  - `scripts/agents/runner.ts`: `parseArgs` (add `--cleanup-only`), the `tick()` loop (sweep at start and on every tick; exit rule), `releaseSlot`, and the Ctrl+C path.
  - `scripts/agents/loop.ts`: `tickPlan`. A live session on a stopped ticket currently stays `running`, so a stop goes here or in `decide`.
  - `scripts/agents/decide.ts`: `decide`, `stopReason`, `exclusiveLabels`.
  - `scripts/agents/github.ts`: `getIssue` exists; add `getPr` and `deleteBranch`.
  - `scripts/agents/worktrees.ts`: `removeWorktree`, `removalRefusal` and `listWorktrees` exist; add branch facts (tip, checked out where, commits beyond `origin/master`) and prune.
  - `scripts/agents/state.ts`: drop a ticket's entry.
- Read: `scripts/agents/claude.ts` (`runSession` aborts on a signal; the runner has one controller for all sessions, so a per-ticket stop needs its own).

**Steps:**
- **When:** the sweep runs at start and on every tick. `--cleanup-only` sweeps once and exits without starting sessions, and `--dry-run` prints the cleanup actions as well. The runner exits once only open PRs are left, so the next `bun run agents <parent>` or `--cleanup-only` cleans up merged tickets.
- **Which tickets:** every ticket in `state.json`, not only the parent's current sub-issues. Fetch each one's issue state and PR state directly, so that a ticket unlinked from the parent still gets cleaned up.
- **GitHub:** add `getIssue(n)`, `getPr(n)` (state, `merged`, head sha) and `deleteBranch(name)`. `deleteBranch` treats 404/422 as already gone and checks first that the remote tip equals the merged PR's head.
- **Cases:**

  | Case | Action |
  | --- | --- |
  | Closed, or PR merged, while its session runs | Stop the session, stop the slot's servers and browser, run `slot:down`, then clean up as below. `decide` returns a stop instead of `running`. |
  | PR open, worktree clean | Remove the worktree and keep the branch (default 4). |
  | Closed or merged, worktree clean | Close the worktree's playwright-cli sessions (from the worktree), `git worktree remove`, `git worktree prune`. |
  | Worktree dirty | Keep it and report it. The branch is kept too. |
  | PR merged, local tip equals the PR head | `git branch -D` and delete the remote branch. |
  | Local tip has commits that aren't in the merged PR | Keep the branch and report it. |
  | Closed with no PR, branch has nothing beyond `origin/master` | Delete the local branch. |
  | Closed with unmerged work (closed as not planned, or PR closed unmerged) | Remove a clean worktree, keep the branch and report it. |
  | PR merged, issue still open | Clean up the branch and worktree, leave the issue and its labels, and report it. |
  | Open PR on a closed issue, or PR closed unmerged on an open issue | Report only. |
  | Branch checked out somewhere else (for example the main checkout) | Keep it and report it. |
  | `agent:skip` added mid-flight | `decide` already frees the slot. Keep the worktree for the user and report it. |
  | Open ticket with `agent:failed` | Keep everything for debugging until the ticket closes. |
  | Worktree folder deleted by hand | `git worktree prune`, then apply the branch rules. |
  | Lease for a closed issue, an issue not in `state.json` or a worktree that's gone | `slot:down` and drop the lease. |
  | Reopened issue | Nothing. The outcome labels keep it from being picked up again. |
  | Ctrl+C | Nothing. The next start resumes. |

- **Labels:** on a closed issue, remove the transient labels and keep `agent:pr-open`, `agent:failed` and `agent:skip`.
- **Logs and state:** delete `.agent-runs/<issue>/` and the ticket's state entry only when the sweep keeps nothing else for it.
- **Guards:**
  - Never the main checkout, `master`, the base branch or anything not recorded in `state.json`.
  - No `--force` on any git command.
- **Console:** one line per action. Kept leftovers are listed at start, at exit and when a new one appears, not on every tick.

**Tests that matter:**
- `planCleanup` never removes the main checkout, a dirty worktree or anything not in `state.json`.
- It never deletes a branch whose tip differs from its merged PR's head, or that has commits beyond `origin/master` and no merged PR.
- A ticket closed while its session runs gets a stop and its slot is freed.
- A reopened issue with `agent:pr-open` stays finished.
- Running the plan on the state after applying it gives no actions (the sweep is idempotent).
- `--dry-run` changes nothing.

**Done when:**
- Closing phase 5's test ticket and rerunning removes its worktree, branch, lease, logs, state entry and transient labels.
- A dirty test worktree is kept and reported.
- A second `--cleanup-only` changes nothing.

**Verify:** None.

### Log (2026-12-15, `feat(tooling): add the agent runner's cleanup sweep for finished, closed and abandoned tickets`)
- Shipped:
  - `scripts/agents/cleanup.ts`: pure `planCleanup(facts)` returning ordered actions (stop, drop-session, release, remove-worktree, forget-worktree, delete-branch, delete-remote-branch, remove-labels, forget) and kept items with reasons; `gatherFacts` (issue and PR state fetched per `state.json` entry, reusing the tick's sub-issue data; local tip, where it's checked out, commits beyond the bases; remote tip only for done tickets); `applyCleanup`, which skips a ticket's remaining actions after one fails.
  - `runner.ts`: the sweep runs at the end of every tick; `--cleanup-only` (no parent needed) sweeps once and exits; `--dry-run` also prints the cleanup plan; kept items are printed when new and listed at exit; per-ticket `AbortController`s so one session can be stopped; a freed slot wakes the loop at once instead of after the 60 s poll; a pid lock at `.agent-runs/runner.pid`.
  - `decide.ts`: a busy lease on a closed ticket gives `stop` instead of `running`.
  - `github.ts`: `getPr`, `remoteBranchTip`, `deleteBranch(name, expectedSha)` (`gone` on 404/422, `moved` when the tip differs, and then nothing is deleted).
  - `worktrees.ts`: `worktreeList` (path and branch), `canonicalPath`, `worktreeStatus`, `branchTip`, `commitsBeyond`, `deleteLocalBranch`, `fetchMaster`, `currentBranch`; `removeWorktree` also handles a folder deleted by hand.
  - 26 new tests (`cleanup`, `decide`, `github`).
- Differs from plan:
  - "Nothing beyond `origin/master`" is checked against `origin/master` and the ticket's recorded base. Otherwise every ticket branched with `--base agent-runner` would count the base's own commits and never be deleted.
  - A local branch is deleted with `git update-ref -d refs/heads/<b> <tip>`, not `git branch -D`. It only deletes while the tip is still the checked one and uses no force flag.
  - `git worktree remove` on a missing folder drops it from git's list, so the sweep doesn't run a repo-wide `git worktree prune`, which would also touch worktrees the runner didn't make. A missing folder git doesn't know is just dropped from the state.
  - Adopted worktrees (found, not made) and their branches are kept and reported. A remote branch is deleted only when its tip is the merged PR's head, whatever the local branch.
  - A closed ticket's live session is stopped from both `decide` (listed tickets) and the sweep (tickets no longer under the parent). The next tick drops the session, and `decide` or the sweep frees the slot before the worktree goes.
  - An open ticket whose worktree folder is gone also loses its lease, and the worktree is dropped from the state; the next step re-creates it from the branch.
  - The pid lock wasn't in the plan. It stops a `--cleanup-only` from running next to a live runner, which would free its slots and write `state.json` at the same time.
  - `state.ts` wasn't changed. The forget action deletes the entry itself.
- Checked:
  - On #129 (closed as not planned) with a fake slot 3 lease and an untracked file in its worktree: `--cleanup-only --dry-run` printed the plan and left `state.json` unchanged (same md5). `bun run agents 128 --base agent-runner` freed slot 3 (`slot:down` ran), removed `agent:needs-human`, kept the dirty worktree and its branch with the reason, listed it at exit and removed the pid file. After the file was deleted, `--cleanup-only` removed the worktree (closing its playwright-cli sessions first), deleted the branch, logs and state entry. A second `--cleanup-only` changed nothing. With the pid of a live process in the lock, the runner refused to start.
  - `getPr` (merged PR #127) and `remoteBranchTip` (master, a missing branch) were checked read-only against GitHub.
  - Not checked for real: stopping a live session when its issue closes, `deleteBranch` on GitHub, removing the worktree when a PR opens, and the merged-PR branch rules. Phase 7 covers them.
  - `bun run verify` exited 0: 1122 + 458 + 188 tests.

## Phase 7: Trial run on a test parent

**Goal:** the full flow works end to end, in parallel, on real tickets.

**Files:** fixes go where the trial shows.
- `scripts/agents/runner.ts`: `tick`, `sweep`, `startStep`, `launch`, `stopSession`, `sessionEnded`, `finishStep` and `writeTransition` (push and PR).
- `scripts/agents/cleanup.ts`: `planCleanup` (what is removed or kept), `gatherFacts` and `applyCleanup`.
- `scripts/agents/decide.ts` (`decide`, `transition`), `loop.ts` (`tickPlan`), `github.ts` (`createPr`, `deleteBranch`, `listTickets`), `worktrees.ts` and `claude.ts` (`parseSession`).
- `scripts/agents/contract.md`, `.agents/skills/ticket-questions/` and `.agents/skills/ticket-ship/` for what the sessions do.
- Tests in `scripts/agents/tests/`. Runner logs in `.agent-runs/<issue>/`.

**Steps:**
- **Set-up:** with the user's OK, create a parent "Agent runner trial" with five sub-issues:
  - A: a small UI copy change that needs a decision.
  - B: a small non-UI change with nothing to decide.
  - C: blocked by A.
  - D: labelled `agent:skip`.
  - E: closed by the user during its questions step.
- **What to check while it runs:**
  - A gets a questions comment with working screenshots and `agent:needs-human`.
  - B goes straight to planning.
  - After the user swaps A's label, A and B build in slots 1 and 2 at the same time.
  - C waits until A's PR is merged.
  - D is never touched.
  - Every PR targets `master`, has `Closes #N` and `human-review`, and doesn't contain the plan files.
  - E's session stops when E closes, its slot frees, and its worktree and branch are removed.
  - Once A's and B's PRs merge, a rerun removes their worktrees, local and remote branches, logs and state entries, and leaves only the outcome labels. A second rerun changes nothing.
- **Restart:** stop the runner during a phase and start it again; the phase resumes.
- Fix what breaks and record the gotchas in the standing notes.

**Tests that matter:**
- A regression test for each bug the trial finds in pure code.

**Done when:**
- All five tickets end in the expected state without a manual prompt, and the cleanup leaves nothing it didn't report.

**Verify:** The trial itself is the end-to-end check. Each ticket's app checks run in its slot.

### Log (2026-12-16, `fix(tooling): push the agent runner's branches with gh credentials, found in the trial run`)
- Shipped:
  - Trial on parent #128: A #131 (Services empty state), B #132 (`--help` for `dev:seed-scenario`), C #133 (Pages empty state, blocked by #131), D #134 (`agent:skip`), E #135 (closed during its questions step). PRs #137 (A) and #136 (B) were merged by the agent at the user's request; C's PR #138 is open.
  - Fix: `git push` failed with no HTTPS credentials (git's `cache` helper had expired and nothing could answer a prompt). `pushCommand` in `github.ts` now pushes with `gh auth git-credential` as the only helper and `GIT_TERMINAL_PROMPT=0`, with a test.
  - Before the trial, as separate commits: slots set `SEED_EMAIL_BASE=seed@seed-scenario.test` (`fix(tooling): seed runner slots with .test addresses …`), and the contract says to simulate Polar webhooks instead of a real checkout. `agent-runner` reached master through PR #130 (merge commit), because master's ruleset requires a PR.
  - #129's screenshot, which showed an alias of the owner's address: the comment was deleted and reposted without the image, and `agent-assets` was reset to its root commit.
- Differs from plan:
  - `example.com` can't be the seed domain: it publishes a null MX, so sign-up's `refuseUndeliverableEmail` refuses it. `.test` is allowed outside prod.
  - The screenshot URLs embed a commit SHA, so the old #129 image is still served (HTTP 200) after the branch reset, until GitHub garbage-collects it or Support purges it. Editing a comment instead of deleting it would also keep the old body in its public edit history.
  - The agent answered A and C on GitHub with the user's choices ("1A, 2B, 3A" and "1B") and swapped the labels; a background loop closed E 45 s after it got `agent:asking`.
  - The restart check interrupted three sessions at once (A's phase, B's ship, C's questions); all three resumed.
- Checked in the running app (the trial is the check):
  - A got a questions comment with a working screenshot showing a `seed+seed-…@seed-scenario.test` alias, and `agent:needs-human`. B found nothing to decide and went straight to planning in slot 1. After A's label swap, A planned in slot 2 while B built in slot 1.
  - SIGINT during A's phase stopped all sessions in 2 s with their ids in `state.json`; the next start printed `resume the phase/ship/questions session` and each finished.
  - Every PR targets `master`, has `Closes #N` and `human-review`, and its diff has only the change (the plan files were added and deleted on the branch). Each worktree was removed when its PR opened, and the branch kept.
  - E's session stopped within a minute of the close, slot 3 was freed, and its worktree, local branch, `agent:asking` label, logs and state entry were removed.
  - C waited (`blocked by #131`) until #131 closed, then built. After the merges the live runner deleted A's and B's local and remote branches, logs and state entries; they keep only `agent:pr-open`. Two reruns changed nothing and reported only C's branch (PR open). No worktrees, leases, slot ports or slot browsers were left; D has no comments.
  - Timings: questions 2–3.5 min, plan about 45 s, a one-line phase 1–5 min (A's included an e2e check), ship about 1 min. C's four sessions cost $0.52 in total.
  - `bun run verify` exited 0: 1122 + 458 + 189 tests.

## Phase 8: Review, docs and cleanup

**Goal:** the destructive and trust-sensitive parts have been reviewed, and the runner is documented.

**Files:**
- Destructive paths: `scripts/agents/slot.ts` (kills by port, `slot:down`), `Sinwy.Backend/scripts/slotDb.ts` (drops and migrates slot databases), `Sinwy.Backend/scripts/setupAgentDb.ts` (`~/.pgpass`, service files), `scripts/agents/worktrees.ts` (worktree add and remove, `update-ref -d`), `scripts/agents/cleanup.ts` (`planCleanup`, `applyCleanup`), `scripts/agents/github.ts` (`pushCommand`, `deleteBranch`, `uploadScreenshot` and its SHA-pinned URLs) and `scripts/agents/runner.ts` (`writeTransition`, `stopSession`, `sweep`).
- Trust boundary: `scripts/agents/contract.md`, the comment reading in `github.ts` and the prompts in `runner.ts`.
- Secrets in logs: `scripts/agents/claude.ts` (the env passed to sessions) and the `.jsonl` and `slot-*.log` files under `.agent-runs/`.
- Docs: `README.md` (AI Agents section) and `CLAUDE.md`.
- Cleanup: `.agent-runs/trial-console.log`, `/tmp/trial-shots/`, the trial issues #128–#135 and PR #138.

**Steps:**
- **Review:**
  - Dropping databases, killing processes by port, removing worktrees, git push and branch operations, and the cleanup sweep's deletions (local and remote branches, `.agent-runs/` logs).
  - The owner-only trust boundary for comments.
  - Secrets in `.agent-runs/` logs.
  - Fix what's found.
- **Docs:**
  - A README section: starting the runner, `--cleanup-only`, the labels and what each means, slots and their ports, where logs are and what cleanup keeps.
  - One CLAUDE.md line on slot env if agents need it.
- **Cleanup:**
  - Stop every dev server started during this plan.
  - Check that the runner's cleanup left no trial worktrees, branches or slot leases. Remove anything it kept, and report why it kept it.
  - Delete probe scripts and scratch screenshots.
  - Ask the user whether to close the trial issues, what to do with PR #138, and whether to land phase 7's and phase 8's commits on master through a PR.

**Tests that matter:** none beyond fixes from the review.

**Done when:**
- The review findings are fixed or reported.
- The README explains how to run the runner.
- Nothing from the trial is left running.

**Verify:** None.

### Log (2026-12-16, `fix(tooling): refuse symlinked screenshots and foreign port listeners in the agent runner, and document it`)
- Shipped:
  - Review of every destructive path. Fixed two problems:
    - **Screenshot upload:** the result schema limited paths to `.agent-screenshots/*.png`, but the runner read the file following symlinks. A session could link `x.png` to any file, such as `.env` or `~/.ssh/*`, and the runner would publish it to the public repo. `readScreenshot` now requires the real path to be that path in the worktree, a regular file of at most 10 MB and a PNG signature. Tests cover a symlinked file, a symlinked folder and a non-PNG.
    - **Kill by port:** `stopListeners` sent SIGTERM/SIGKILL to any process on the slot's ports. It now refuses (the slot command fails with the pid and its cwd) unless the process's cwd is inside a registered worktree other than the main checkout. `insideWorktree` has tests.
  - `.agent-runs/` is made mode 0700 at start, because session transcripts can hold code and data. The unused `listComments` and its schema are removed from `github.ts`.
  - README "Agent runner" section: commands and flags, labels, slots and ports, logs, what cleanup removes and keeps, the screenshot caveat and the trust boundary.
  - Deleted: `.agent-runs/trial-console.log`, `/tmp/trial-shots`, `/tmp/agent-runner-trial`, `/tmp/wtprobe`, `/tmp/slotprobe` and the earlier phases' `/tmp/slot*-*.log` and `/tmp/verify-slot1.out`.
- Reviewed and left as is:
  - `slotDb.ts` drops only `sinwy_slot<n>` (`assertSlotDatabase`), only with a local `NODE_ENV` and DB host. `DB_URL` is built from the checked `POSTGRES_HOST`.
  - `setupAgentDb.ts`: the agent roles are cluster-wide, so each `slot:up` rotates their password and rewrites the shared `~/.pgpass` entry (`host:port:*:role`) under the lock. Because PUBLIC keeps CONNECT, the roles can also connect to other local databases, such as slot 0's `bunapp`, where an earlier setup granted them table rights. This is a local dev box; noted, not changed.
  - Worktree removal goes through `removalRefusal` twice (plan and apply), never `--force`. Only folders directly in `../Sinwy-worktrees` that git lists are removed. Branch deletion is `update-ref -d` with the expected tip, and protected branches are refused again at apply time.
  - Remote deletion checks the tip and then deletes. GitHub has no conditional ref delete, so a push in between could still be deleted. It applies only to merged PR heads, so the window is small.
  - `git push` is never forced and pushes only the recorded branch. master's ruleset blocks a direct push anyway.
  - Trust boundary: the runner itself never reads comments. Sessions read the issue with `gh`, and the contract tells them to trust only the owner. Label swaps need triage rights, so outsiders can't move a ticket. A session's `comment` and PR body are still posted as the owner without review. A PR body could say `Closes #other`, but the human merges.
  - Secrets: sessions get the runner's env, minus `CLAUDECODE` and `CLAUDE_CODE_ENTRYPOINT` and plus `LD_LIBRARY_PATH`. The committed `.claude/settings.json` denies reading `.env*`, `~/.pgpass` and `/proc/*/environ`. A pattern scan of every `.jsonl` and `slot-*.log` (GitHub tokens, `sk-ant-`, Polar tokens, `whsec_`, `*SECRET=`, `*PASSWORD=`, pgpass lines, the owner's email) matched only `POLAR_SERVER=sandbox`.
- Differs from plan: no CLAUDE.md line. The `e2e-test` skill and the contract already use `$WEB_URL` and `$BACKEND_URL`.
- Checked in the running app:
  - `slot.ts stop 3` with a listener on 3301 started in `/tmp` refused (exit 1) and left it running.
  - With a listener started in a temporary worktree `../Sinwy-worktrees/0-probe`, it stopped the listener (exit 0). The probe worktree was removed.
  - Leftovers: no listeners on slot ports, no leases, no worktrees. `state.json` holds only #133 (branch and logs, PR #138 open). Slot databases and `~/.config/sinwy/slot<n>/pg_service.conf` stay by design.
  - Not checked: a live screenshot upload with the new check (unit tests only).
  - `bun run verify` exited 0: 1122 + 458 + 200 tests.
