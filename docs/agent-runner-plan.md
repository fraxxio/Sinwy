# Agent runner plan

A local runner that takes the open sub-issues of a GitHub parent issue to pull requests without manual prompting. Each ticket gets a worktree. Agents post their questions on the issue, wait for an answer, plan, build one phase per fresh `claude -p` session and ship a PR. At most two tickets are built at once, and each runs its own copy of the stack (a "slot") so they don't collide.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [agent-runner-log.md](agent-runner-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Slot-aware stack | – | done | `feat(web, backend): let the web port, test database and psql service file come from env` |
| 2 | Slot scripts | 1 | done | `feat(tooling, backend): add slot:up and slot:down so a worktree runs its own copy of the stack` |
| 3 | Ticket skills and the unattended contract | 2 | done | `feat(tooling): add the ticket-questions and ticket-ship skills and the result contract for runner sessions` |
| 4 | Runner core: GitHub and decisions | 3 | done | `feat(tooling): add the agent runner's GitHub adapter and the ticket decision logic, with a dry run` |
| 5 | Runner sessions, slots and loop | 4 | done | `feat(tooling): run the agent runner loop with claude sessions, slot leases, usage-limit pauses and resume` |
| 6 | Ticket cleanup | 5 | done | `feat(tooling): add the agent runner's cleanup sweep for finished, closed and abandoned tickets` |
| 7 | Trial run on a test parent | 6 | done | `fix(tooling): push the agent runner's branches with gh credentials, found in the trial run` |
| 8 | Review, docs and cleanup | 7 | todo | |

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
4. Worktrees live at `../Sinwy-worktrees/<N>-<slug>` on branch `<N>-<slug>`. After its PR opens, a ticket's worktree is removed if it's clean; the branch stays until the PR is merged (see 11).
5. The plan for ticket N is `docs/issue-<N>-plan.md` with log `docs/issue-<N>-log.md`.
6. Slot n (1–3): web port `3000 + 100n`, backend port `3001 + 100n`, databases `sinwy_slot<n>` and `sinwy_slot<n>_test`, browser session `slot<n>`. The dev database is dropped and migrated again each time a ticket takes the slot.
7. `--permission-mode auto`, a 3-hour wall-clock limit per step, a 60-second poll.
8. Every agent comment starts with a visible line naming it as the agent's and carries a hidden `<!-- agent-runner -->` marker.
9. A failed step gets no automatic retry: `agent:failed`, a comment with the summary and the log path, and the slot is freed. Only a usage-limit stop is paused and resumed.
10. Handling PR review comments is out of scope; the human takes over at `human-review`.
11. Cleanup touches only what `.agent-runs/state.json` records the runner made, never with `--force`. Once a ticket is closed or its PR is merged:
    - its session is stopped and its slot freed;
    - its worktree is removed if clean;
    - its local and remote branch are deleted if the PR merged that exact tip, or if the branch has nothing beyond `origin/master`;
    - its transient labels (`agent:asking`, `agent:needs-human`, `agent:answered`, `agent:planning`, `agent:building`, `agent:shipping`) are removed. `agent:pr-open`, `agent:failed` and `agent:skip` stay as the record, so a reopened issue isn't picked up again until the user removes them;
    - its `.agent-runs/<issue>/` logs and state entry are deleted once nothing else is kept.

    Anything kept is reported with the reason. Screenshots on `agent-assets` stay, because closed issues still embed them. PRs are never closed or reopened.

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
  - `rate_limit_event` carries `rate_limit_info` with `status`, `resetsAt` (epoch seconds), `rateLimitType` (`five_hour` seen) and `overageStatus`. Only `status: "allowed"` has been seen; per the docs, `rejected` is a hit limit (see the phase 5 log).
- **Runner loop (phase 5):**
  - `tick()` in `runner.ts` loads tickets, then `tickPlan` (`loop.ts`) gives `resume`, `abandon` and the `decide` result. All state changes go through `serial()`, and nested `serial` calls deadlock. Sessions run outside it. See the phase 5 log.
  - `.agent-runs/state.json` (`state.ts`): `tickets[N]` holds `worktree`, `branch`, `base`, `adopted` (found, not made), `pr` and `session`, plus `slots` (`{ slot, issue }`) and `pausedUntil`. A lease is busy iff its ticket has a `session`. Logs are in `.agent-runs/<N>/`: `<ts>-<step>[-resume].jsonl` and `<ts>-slot-<up|stop|down>.log`.
  - Every GitHub write has now run for real. `git push` goes through `pushCommand` (`github.ts`), which uses `gh`'s token, because git's own `cache` helper expires and nothing can answer a prompt (phase 7 log).
  - Trial timings on `claude-sonnet-4-6`: questions 2–3.5 min, plan about 45 s, a small phase 1–5 min, ship about 1 min. A small ticket costs about $0.5–1 in total. `slot:up` takes about 2 s.
  - Ctrl+C stops every session in about 2 s and the next start resumes each one (phase 7). The usage-limit pause and the 3-hour limit are still untested.
- **Cleanup (phase 6):**
  - The sweep (`planCleanup` in `cleanup.ts`, applied by `sweep` in `runner.ts`) runs at the end of every tick, after the decisions, and through `bun run agents --cleanup-only` (no parent). The runner exits while merged tickets are still uncleaned, so merged PRs are cleaned by the next start or `--cleanup-only`.
  - A merged PR's issue is closed by GitHub a moment later, so a tick between the two reports "PR is merged but the issue is open" and keeps the labels. The next tick cleans it (phase 7 log).
  - A closed ticket's live session is aborted through its own controller. The next tick (woken at once) drops the session and frees the slot, and only then does the sweep remove the worktree.
  - A branch counts as having no work when it has nothing beyond `origin/master` and the ticket's recorded `base`. Branches are deleted with `update-ref -d <ref> <tip>`. Protected: `master`, the run's `--base`, every recorded base and the main checkout's branch.
  - `.agent-runs/runner.pid` holds the running runner's pid, so a second runner or `--cleanup-only` refuses to start. See the phase 6 log.
  - Waiting on the runner from a Claude session: background shells can't see host PIDs, but foreground `kill -0` and `kill -INT <runner.pid>` work. Follow the console file with a Monitor and match the runner's lines, not bare words like `failed` (the labels line has `agent:failed`).
- **Screenshots:**
  - Slots seed `seed+seed-<runId>-<label>@seed-scenario.test` (`SEED_EMAIL_BASE` in `slotConfig`), so screenshots don't show the owner's address. `example.com` fails sign-up's mail check (null MX).
  - Screenshot URLs pin the `agent-assets` commit SHA, so deleting or rewriting the branch doesn't take an image offline; only GitHub Support can purge it. #129's old image (commit `acacb58`) is still served. Phase 8's review should weigh this.
- **Branches:** master's ruleset requires a PR (no approvals) and blocks force-push and deletion. `agent-runner` reached master through PR #130 with a merge commit; phase 7's fix commit is on local `agent-runner` only. Worktrees branch from `origin/master`, which has the skills and the contract.
- **Runner sessions (phase 3):** the contract is `scripts/agents/contract.md`; the result schema is `resultSchema(step)` in `scripts/agents/result.ts`.
- **Trial tickets (parent #128):** #129 and #135 are closed and cleaned. #131 and #132 are closed with merged PRs #137 and #136, and keep only `agent:pr-open`. #133 is open with PR #138; its branch and state entry are kept until the PR merges. #134 has `agent:skip`. The console log of the whole trial is `.agent-runs/trial-console.log`.
- **Repo and tools:**
  - The `.claude/skills/*` symlinks are committed, so worktrees get the skills.
  - `.claude/settings.local.json` is in the repo's `.gitignore`. Worktrees branched before phase 2's commit don't ignore it.
  - Slot 0's dev database is `bunapp` (from `.env`).
- **GitHub (login `fraxxio`, repo `fraxxio/Sinwy`, public):** sub-issues and blockers are read by `listTickets`. #73 has 28 sub-issues, 8 open.
- **Other shared services:**
  - Seeded users get a random `runId`, so Polar sandbox customers from different slots don't clash.
  - ngrok forwards only to 3001, and Google sign-in only allows `localhost:3000`. Agents in other slots log in with `dev:login-as` and simulate Polar webhooks.
  - Browsers don't separate `localhost` cookies by port. playwright-cli sessions have their own profiles, so this affects only the user's own browser.

---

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
