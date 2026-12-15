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
| 6 | Ticket cleanup | 5 | todo | |
| 7 | Trial run on a test parent | 6 | todo | |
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
  - Already there for phase 6: `github.getIssue(n)` (state and labels), `removeWorktree(path)` behind the pure `removalRefusal`, `listWorktrees()`, and `bun run scripts/agents/slot.ts stop <n>`.
  - Verified against GitHub: `ensureLabels` (the labels now exist), `changeLabels`, `postComment`, `uploadScreenshot` (`agent-assets` now exists) and `getIssue`. Not yet run for real: `git push` and `createPr`.
  - A questions step on #129 took 3.3 min, 31 turns and $0.61, on the user's default model (`claude-sonnet-4-6`). `slot:up` took 2 s.
  - Ctrl+C mid-session, resume, the usage-limit pause and the 3-hour limit are untested; phase 7's restart check covers resume.
  - **Screenshots show seeded emails, which are built from the owner's address** (`seedScenario`'s `emailBase`: `<local>+seed-<runId>-<label>@<domain>`). #129's comment already shows one. Ask the user how to fix it before phase 7 posts more.
  - Waiting on the runner from a Claude session: foreground `sleep` is blocked, and background shells can't see host PIDs (`kill -0` and `/proc/<pid>` fail). Wait in a background loop on the console file, and match the runner's line for the outcome, not bare words like `failed` (the labels line has `agent:failed`).
  - **`origin/master` has none of the runner's commits** (they're on the local, unpushed `agent-runner` branch), so a worktree branched from it has no `ticket-questions` or `ticket-ship` skill and no contract. Use `--base agent-runner` until they're merged. PRs still target `master`, so a PR from that base carries all of `agent-runner`. Ask again before phase 7 opens PRs from it.
- **Runner sessions (phase 3):** the contract is `scripts/agents/contract.md`; the result schema is `resultSchema(step)` in `scripts/agents/result.ts`.
- **Trial tickets:** parent #128 "Agent runner trial" has sub-issue #129 (an empty-invoices copy change), now at `agent:needs-human`, with worktree `../Sinwy-worktrees/129-account-billing-reword-the-empty-no-invo` and its state entry. Phase 6 can use #129 for its cleanup check, and phase 7 can reuse #128 as its parent.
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

---

## Phase 7: Trial run on a test parent

**Goal:** the full flow works end to end, in parallel, on real tickets.

**Files:** `scripts/agents/*` from phases 4–5; fixes go where the trial shows.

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

---

## Phase 8: Review, docs and cleanup

**Goal:** the destructive and trust-sensitive parts have been reviewed, and the runner is documented.

**Files:** `scripts/agents/*`, `Sinwy.Backend/scripts/slotDb.ts`, `Sinwy.Backend/scripts/setupAgentDb.ts`, `README.md` (AI Agents section), `CLAUDE.md`.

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
  - Ask the user whether to close the trial issues.

**Tests that matter:** none beyond fixes from the review.

**Done when:**
- The review findings are fixed or reported.
- The README explains how to run the runner.
- Nothing from the trial is left running.

**Verify:** None.
