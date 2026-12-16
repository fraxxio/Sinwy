---
name: ticket-ship
description: Get a finished ticket's branch ready for its pull request. Rebase it on master, remove the ticket's plan and log, run verify, commit, and write the PR title and body. Run by the agent runner with the issue number.
disable-model-invocation: true
---

# Ticket ship

The argument is the issue number, `<N>`. You run under the agent runner's contract: you prepare the branch, the runner pushes it and opens the PR.

1. **Rebase.** Start from a clean tree: if `git status --short` lists anything, return `failed` with the files. Then run `git fetch origin master` and `git rebase origin/master`.
   - Resolve a conflict only when it's trivial: imports, both sides adding unrelated lines next to each other, or `bun.lock` (take master's and run `bun install`).
   - Anything else: `git rebase --abort`, then return `failed` with the conflicting files in `summary`.
2. **Remove the plan.** `git rm` whichever of `docs/issue-<N>-plan.md` and `docs/issue-<N>-log.md` exist. Leave other docs the ticket changed.
3. **Verify.** Run `bun run verify` and read its whole summary.
   - A failure the rebase caused, with a small, clear fix: fix it.
   - Anything else: return `failed` with the failing step and its first errors in `summary`. Don't commit.
4. **Commit** the removal and any fix with a single-line title in the repo's style, such as `docs: remove the issue #<N> plan and log`.
5. **Return `done`** with:
   - `prTitle`: one line in the repo's commit style (`feat(web): …`, `fix(backend): …`) covering the whole branch. Read `git log origin/master..HEAD --format=%s` for its commits.
   - `prBody`: two or three plain lines on what changed and why, a blank line, then `Closes #<N>`.
