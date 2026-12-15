# Agent runner plan

A local runner that takes the open sub-issues of a GitHub parent issue to pull requests without manual prompting. Each ticket gets a worktree. Agents post their questions on the issue, wait for an answer, plan, build one phase per fresh `claude -p` session and ship a PR. At most two tickets are built at once, and each runs its own copy of the stack (a "slot") so they don't collide.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [agent-runner-log.md](agent-runner-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Slot-aware stack | – | done | `feat(web, backend): let the web port, test database and psql service file come from env` |
| 2 | Slot scripts | 1 | done | `feat(tooling, backend): add slot:up and slot:down so a worktree runs its own copy of the stack` |
| 3 | Ticket skills and the unattended contract | 2 | done | `feat(tooling): add the ticket-questions and ticket-ship skills and the result contract for runner sessions` |
| 4 | Runner core: GitHub and decisions | 3 | todo | |
| 5 | Runner sessions, slots and loop | 4 | todo | |
| 6 | Trial run on a test parent | 5 | todo | |
| 7 | Review, docs and cleanup | 6 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Flow per ticket.** Questions → human answers → plan → one phase per session → ship → PR. Every step is a fresh `claude -p` process, so the context is clear between steps.
- **Which tickets.** All open sub-issues of the given parent, in the parent's order, except those labelled `agent:skip`.
- **Answers.** The agent's questions go in an issue comment (with screenshots for UI), and the issue gets `agent:needs-human`. The user answers in comments and then swaps the label to `agent:answered`; only that swap moves the ticket on. A follow-up question repeats the cycle.
- **No notifications.** The user watches labels. (All GitHub writes are as the user's account, which GitHub doesn't notify about.)
- **Start.** `bun run agents <parent issue>` in a terminal. It polls while tickets are in progress or waiting, exits when nothing is left, and a rerun resumes from labels and worktrees.
- **Model.** The user's default model for every step.
- **Concurrency.** Slots 1–2 build tickets (plan, phases, ship). Slot 3 only runs the questions step, one ticket at a time, ahead of the build slots. Slot 0 is the user's own stack and is never touched.
- **Ordering.** A ticket that GitHub marks as blocked by an open issue is not built until the blocker closes. Its questions may still run ahead.
- **Branches and PRs.** Each ticket branches from fresh `origin/master` and its PR targets `master`. The PR body is two or three lines plus `Closes #N`, and the PR gets the `human-review` label. The ship step deletes the ticket's plan and log files in the last commit, after verify passes. Stacked PRs are out of scope.

### Defaults (not yet confirmed; change only if asked)

1. The runner does every GitHub write (comments, labels, screenshot upload, push, PR). Agents only read GitHub with `gh` and return a structured result.
2. Labels: `agent:skip` and `agent:answered` (set by the user); `agent:asking`, `agent:needs-human`, `agent:planning`, `agent:building`, `agent:shipping`, `agent:failed` and `agent:pr-open` (set by the runner); `human-review` on the PR. When the questions step finds nothing to ask, the runner sets `agent:answered` itself, with a one-line comment.
3. Screenshots go to an orphan branch `agent-assets` at `<issue>/<file>.png` through the contents API and are embedded with `raw.githubusercontent.com` URLs. The repo is public, so screenshots use seeded data only.
4. Worktrees live at `../Sinwy-worktrees/<N>-<slug>` on branch `<N>-<slug>`. After its PR opens, a ticket's worktree is removed if it's clean; the branch stays.
5. The plan for ticket N is `docs/issue-<N>-plan.md` with log `docs/issue-<N>-log.md`.
6. Slot n (1–3): web port `3000 + 100n`, backend port `3001 + 100n`, databases `sinwy_slot<n>` and `sinwy_slot<n>_test`, browser session `slot<n>`. The dev database is dropped and migrated again each time a ticket takes the slot.
7. `--permission-mode auto`, a 3-hour wall-clock limit per step, a 60-second poll.
8. Every agent comment starts with a visible line naming it as the agent's and carries a hidden `<!-- agent-runner -->` marker.
9. A failed step gets no automatic retry: `agent:failed`, a comment with the summary and the log path, and the slot is freed. Only a usage-limit stop is paused and resumed.
10. Handling PR review comments is out of scope; the human takes over at `human-review`.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Slots (phase 2):**
  - `bun run slot:up <n> <worktree>` takes about a second with a warm bun cache. `bun run slot:down <n>` keeps the database. The env map is `slotConfig` in `scripts/agents/slots.ts`.
  - The env reaches only Claude sessions' Bash commands, through `<worktree>/.claude/settings.local.json`. Anything else started for a slot (servers, manual checks) must have the env exported, for example read from that file.
  - `slot:up` runs are serialised by `~/.config/sinwy/slot-up.lock`, because `~/.pgpass` is shared. The lease is `~/.config/sinwy/slot<n>/lease`.
  - With the slot env, `dev:seed-scenario` and `dev:simulate-polar-webhook` default to the slot's backend (`PORT`), and `dev:login-as` sets cookies for `WEB_APP_URL`. The seed scenario is `pro-org`, not `pro`. See the phase 2 log.
- **playwright-cli sessions are per directory:** `list` and `close` from the main checkout don't see a worktree's sessions, so run them from the worktree.
- **Two Vite instances:** the TanStack devtools bus silently takes a random free port when 4206 is busy, so it needs no slot setting.
- **NixOS:** `bun` commands that load backend code (tests, servers, `dev:*`) need `libstdc++`. When it's missing (`Could not load the "sharp" module`, then hundreds of "before initialization" test failures), prefix `LD_LIBRARY_PATH="$NIX_LD_LIBRARY_PATH:$LD_LIBRARY_PATH"`. The VS Code session lacks it, so the runner must put it in each child session's env (phase 3's manual runs did). `slot:up` itself doesn't need it.
- **Already isolated:** `.storage`, `.emails`, `.playwright-cli/` (including `dev:login-as` storage state), `.verify.log` and server logs live inside the worktree. `STORAGE_LOCAL_DIR` and `EMAIL_OUTBOX_DIR` resolve against `Sinwy.Backend/`.
- **Env overrides win over `.env` files.** Backend `lib/appConfig.ts` and frontend `src/shared/lib/appConfig.ts` load their `.env` files with `dotenv`, which leaves variables that are already set alone. The frontend reads `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET` and `BACKEND_URL` from `.env.local`/`.env`, and the vite proxy targets `BACKEND_URL`.
- **`claude -p` (CLI 2.1.148), probed:**
  - `--json-schema` puts the result in `structured_output`. This works with `--output-format json` and with `stream-json --verbose`, where the last line is `type: "result"`. `stream-json` also emits `rate_limit_event` lines.
  - A user-only skill (`disable-model-invocation: true`) runs headless when the prompt is `/<name> <args>`.
  - `env` in `<cwd>/.claude/settings.local.json` reaches the Bash tool's commands.
  - `--permission-mode auto` works headless. Refused calls are listed in `permission_denials`, and the session goes on. In the probe it refused `echo $SLOT_PROBE` (printing an env var).
  - There's no `--append-system-prompt-file` flag; pass the text to `--append-system-prompt`.
  - A `$schema` key in the `--json-schema` value silently turns structured output off. `resultJsonSchema` strips it. See the phase 3 log.
  - The `ask` rule for `psql service=sinwy_rw` refuses headless (listed in `permission_denials`), so runner sessions can't write data with psql. Whether an `allow` in the worktree's `settings.local.json` overrides it is unchecked; ask the user before relying on it.
  - `rate_limit_event` carries `rate_limit_info` with `status`, `resetsAt` (epoch seconds), `rateLimitType` (`five_hour` seen) and `overageStatus`. Only `status: "allowed"` has been seen.
- **Runner sessions (phase 3):**
  - The contract is `scripts/agents/contract.md`, with `{{issue}}`, `{{owner}}` and `{{plan}}` replaced as plain text. The result schema and its JSON Schema are `resultSchema(step)` and `resultJsonSchema(step)` in `scripts/agents/result.ts`.
  - Agents leave the slot's servers and browser running; the contract promises the runner stops them after every step. They can't be trusted to stop them: in the manual run the agent lost the PIDs.
  - A questions step on #111 took 6–9 minutes, about 100 turns and $2–3, with screenshots.
- **Repo and tools:**
  - The `.claude/skills/*` symlinks are committed, so worktrees get the skills.
  - `.claude/settings.local.json` is in the repo's `.gitignore`. Worktrees branched before phase 2's commit don't ignore it.
  - Slot 0's dev database is `bunapp` (from `.env`).
- **GitHub, probed with `gh` (login `fraxxio`, repo `fraxxio/Sinwy`, public):**
  - `issues/<n>/sub_issues` returns sub-issues in the parent's order, 30 per page by default; pass `per_page=100`. #73 has 28.
  - `issues/<n>/dependencies/blocked_by` returns the blockers, and the issue JSON has `issue_dependencies_summary.blocked_by`.
  - `issues/<n>/parent` returns a sub-issue's parent.
- **Other shared services:**
  - Seeded users get a random `runId`, so Polar sandbox customers from different slots don't clash.
  - ngrok forwards only to 3001, and Google sign-in only allows `localhost:3000`. Agents in other slots log in with `dev:login-as` and simulate Polar webhooks.
  - Browsers don't separate `localhost` cookies by port. playwright-cli sessions have their own profiles, so this affects only the user's own browser.

---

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

---

## Phase 5: Runner sessions, slots and loop

**Goal:** `bun run agents <parent>` runs the whole loop: worktrees, slot leases, one `claude -p` per step, GitHub writes, pause on usage limits, and resume after a restart.

**Files:** all new except the ones named.
- `scripts/agents/runner.ts`: the CLI and the loop.
- `scripts/agents/claude.ts`: spawn a session and parse its result.
- `scripts/agents/worktrees.ts`.
- Edit: root `package.json` (`agents` script) and `.gitignore` (`.agent-runs/`).
- Edit: `scripts/agents/slot.ts`, to export a stop of the slot's servers and browser that keeps the lease. `stopListeners` and the browser close inside `down` already do this.
- Read: `scripts/agents/result.ts` (`resultSchema`, `resultJsonSchema`) and `scripts/agents/contract.md`.

**Steps:**
- **Session command:** `claude -p <prompt>` run in the worktree with:
  - `--permission-mode auto`;
  - `--output-format stream-json --verbose`, logged to `.agent-runs/<issue>/<timestamp>-<step>.jsonl` in the main checkout;
  - `--json-schema`;
  - `--append-system-prompt` with the filled contract;
  - `--session-id` from the runner, saved in `.agent-runs/state.json`.
- **Prompts per step:**
  - Questions: `/ticket-questions <N>`.
  - Plan: `/implementation-plan` for issue #N, writing `docs/issue-<N>-plan.md`, with decisions taken from the owner's comments.
  - Phase: `/implementation-phase docs/issue-<N>-plan.md`.
  - Ship: `/ticket-ship <N>`.
- **Worktrees:** branch `<N>-<slug>` from fresh `origin/master`. Removal refuses the main checkout and dirty worktrees.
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

---

## Phase 6: Trial run on a test parent

**Goal:** the full flow works end to end, in parallel, on real tickets.

**Files:** `scripts/agents/*` from phases 4–5; fixes go where the trial shows.

**Steps:**
- **Set-up:** with the user's OK, create a parent "Agent runner trial" with four sub-issues:
  - A: a small UI copy change that needs a decision.
  - B: a small non-UI change with nothing to decide.
  - C: blocked by A.
  - D: labelled `agent:skip`.
- **What to check while it runs:**
  - A gets a questions comment with working screenshots and `agent:needs-human`.
  - B goes straight to planning.
  - After the user swaps A's label, A and B build in slots 1 and 2 at the same time.
  - C waits until A's PR is merged.
  - D is never touched.
  - Every PR targets `master`, has `Closes #N` and `human-review`, and doesn't contain the plan files.
- **Restart:** stop the runner during a phase and start it again; the phase resumes.
- Fix what breaks and record the gotchas in the standing notes.

**Tests that matter:**
- A regression test for each bug the trial finds in pure code.

**Done when:**
- All four tickets end in the expected state without a manual prompt.

**Verify:** The trial itself is the end-to-end check. Each ticket's app checks run in its slot.

---

## Phase 7: Review, docs and cleanup

**Goal:** the destructive and trust-sensitive parts have been reviewed, and the runner is documented.

**Files:** `scripts/agents/*`, `Sinwy.Backend/scripts/slotDb.ts`, `Sinwy.Backend/scripts/setupAgentDb.ts`, `README.md` (AI Agents section), `CLAUDE.md`.

**Steps:**
- **Review:**
  - Dropping databases, killing processes by port, removing worktrees and git push or branch operations.
  - The owner-only trust boundary for comments.
  - Secrets in `.agent-runs/` logs.
  - Fix what's found.
- **Docs:**
  - A README section: starting the runner, the labels and what each means, slots and their ports, and where logs are.
  - One CLAUDE.md line on slot env if agents need it.
- **Cleanup:**
  - Stop every dev server started during this plan.
  - Remove trial worktrees and slot leases.
  - Delete probe scripts and scratch screenshots.
  - Ask the user whether to close the trial issues.

**Tests that matter:** none beyond fixes from the review.

**Done when:**
- The review findings are fixed or reported.
- The README explains how to run the runner.
- Nothing from the trial is left running.

**Verify:** None.
