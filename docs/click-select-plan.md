# Click selects, never drops plan

In the page builder, a click on a block can turn into a drag and drop ([#89](https://github.com/fraxxio/Sinwy/issues/89)). The screen-reader region then announces "Draggable item Image-<id> was dropped", and Undo turns on with no visible change. This plan sets rules for patching dependencies, finds what records the Undo entry, then patches Puck so that a mouse press becomes a drag only once the pointer moves. When it ships, a plain click on a block selects it and changes nothing.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [click-select-log.md](click-select-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Rules and log for dependency patches | – | done | `docs: add rules and log for dependency patches` |
| 2 | Reproduce and find what records the Undo entry (research only) | – | done | `docs: find what turns a click into a drop in the page editor` |
| 3 | Patch Puck's drag start and lock it with e2e tests | 1, 2 | done | `fix(web): make a click on a block select it, never drop it` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Patch Puck with `bun patch`.** A mouse press on a block starts a drag only after the pointer moves. Touch keeps its press-and-hold. If a Puck release fixes this, upgrade instead.
- **Patching rules come first.** Before any patch lands, a doc in `docs/` sets the rules for patching a package and keeps a log of every patch: what it changes, why, and where upstream stands. Patch only bugs or missing features that our own code can't cover.
- **Research upstream before every patch.** Before patching, the agent spawns a subagent to check the package's upstream repo: whether a newer release already has the change, and whether an issue or pull request covers it. Every link it finds goes into the patch log, so progress can be tracked.
- **Announcement: fix clicks only.** A click no longer starts a drag, so it no longer announces a drop. Real drags keep dnd-kit's id-based text ("Draggable item Image-<id> …"); that is out of scope here.

### Defaults (not yet confirmed; change only if asked)

1. The rules and log live in `docs/dependency-patches.md`, and `CLAUDE.md` gets one line pointing to it.
2. Opening an issue or comment in an upstream repo is outward-facing. The agent drafts the text and posts only after the user approves.
3. More than 3 active patches on one package, or more than 5 in the repo, means asking the user whether to replace, fork or pin that package instead of adding another.

## Standing notes

All phases are done. What later work on this needs:

- **The Puck patch** is `patches/@puckeditor%2Fcore@0.24.0.patch`, logged in `docs/dependency-patches.md`. Chunk file names change on every release, so an upgrade means making it again. The two press tests in `editor.e2e.ts` › clicking fail if it stops applying. See the Phase 3 log.
- **`bun patch --commit` re-resolves the lockfile** and bumped unrelated TanStack packages. Restore `bun.lock`, add only the `patchedDependencies` block, then run `bun install --frozen-lockfile`. See the Phase 3 log.
- **The upstream issue isn't posted.** The draft is in the Phase 3 report; post it only with the user's approval, then put the link in the patch log.
- **`bun run verify` and `bun run test:editor` on this NixOS box** need a 64-bit `gcc-*-lib/lib` from `/nix/store` on `LD_LIBRARY_PATH` (sharp loads `libstdc++.so.6`), for the backend and for the spec's seeding too. See the Phase 1 log.
