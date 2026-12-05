# Click selects, never drops log

Finished phases of [click-select-plan.md](click-select-plan.md), each with its spec and log entry.

## Phase 1: Rules and log for dependency patches

**Goal:** `docs/dependency-patches.md` says when a dependency may be patched, how an agent decides and does it, and logs every patch with its upstream links.

**Files:** `docs/dependency-patches.md` (new), `CLAUDE.md` (one pointer line, next to the `docs/org-rules-map.md` line), `README.md` (the `test:editor` paragraph that says to run the spec before any Puck upgrade: add "and redo its patch, see `docs/dependency-patches.md`").

**Steps:**
- **Rules.** Patch only when all of these hold:
  - it's a bug or missing behaviour users hit, or a blocker for a planned feature;
  - the app can't fix or work around it cleanly through the package's public API, config, overrides or wrapping;
  - no released version has the fix, or upgrading isn't practical now, with the reason written down.

  A patch stays as small as possible: no refactors, no extra features. Each patch fixes exactly one thing and has its own log entry. Add the caps from Defaults 3.
- **Decision procedure for agents, in order:**
  1. Try an app-level fix first, and write down why it doesn't work.
  2. Spawn the upstream-research subagent (brief below).
  3. If a release has the fix, upgrade instead.
  4. If not, follow the steps for making a patch.
- **The upstream-research subagent brief,** written out in the doc ready to copy. Inputs: package, installed version, the behaviour needed. It checks:
  - the package's changelog and releases after the installed version, including canary or next tags;
  - the upstream repo's open and closed issues and pull requests on this behaviour, with their state and any maintainer statement on whether they'll merge it.

  It reports links, versions and a one-line verdict for each. It does no writes upstream.
- **Making a patch:**
  1. `bun patch <pkg>`, then edit every built entry that holds the code (ESM and CJS), then `bun patch --commit <pkg>`.
  2. Add a one-line comment at the use site naming the patch file.
  3. Add a test that fails if the patch stops applying.
  4. Draft an upstream issue or comment and post it only with the user's approval (Defaults 2).
  5. Add the log entry.
- **Upgrade procedure for a patched package:**
  - Before upgrading, run the upstream-research subagent again.
  - If the release has the fix, drop the patch and close the log entry.
  - Otherwise, make the patch again on the new version (built file names can change) and update the entry.
- **The log.** A table of active patches (package@version, patch file, what changes, why, upstream links with their state, guarding test, date), and a "Removed" section for patches that were dropped and why. Phase 3 fills in the first entry, so leave the table empty here.
- Keep the doc short and scannable: rules as a list, procedures as numbered steps, no prose paragraphs.

**Tests that matter:** None (docs only).

**Done when:**
- The doc has rules, the decision procedure, the subagent brief, the steps for making a patch, the upgrade procedure and an empty log.
- `CLAUDE.md` and the README point to it.
- `bun run verify` passes.

**Verify:** None.

### Log (2026-12-05, `docs: add rules and log for dependency patches`)
- Shipped: `docs/dependency-patches.md` with the rules (including the caps from Defaults 3 and the approval rule from Defaults 2), the decision order, a copy-ready upstream-research subagent brief, the steps for making a patch, the upgrade procedure, and an empty Active/Removed log. A pointer line in `CLAUDE.md` after the `docs/org-rules-map.md` line, and the README `test:editor` paragraph now says to redo the patch.
- Differs from plan: "Making a patch" has one extra step, restart the dev server, clear Vite's dependency cache and check the served module, taken from Phase 3 because every patch of a pre-bundled package needs it. The README sentence reads "Redo its patch as `docs/dependency-patches.md` says." so it scans better than the suggested "and redo its patch, see …".
- Checked in the running app: nothing (docs only). The first `bun run verify` failed in `test:server` (414 fails) because sharp couldn't load `libstdc++.so.6`. That is the environment: NixOS with no dev shell in the repo, and the library isn't on the loader path. The first store copy tried was 32-bit (`wrong ELF class: ELFCLASS32`). With `LD_LIBRARY_PATH=/nix/store/1xw5xccqqh1xw3mvd70hyil6x418wxcm-gcc-14.3.0-lib/lib` it exited 0 (1119 server, 424 web, 19 scripts tests).
