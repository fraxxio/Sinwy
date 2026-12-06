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

---

## Phase 2: Reproduce and find what records the Undo entry (research only)

**Goal:** Know which actions turn a click into a drop and what dispatch records the Undo entry and triggers a save, written into Standing notes.

**Files:** `Sinwy.WebFrontend/e2e/editor-fixtures.ts`, `Sinwy.WebFrontend/e2e/editor.e2e.ts` (patterns to copy into a scratch spec), `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PageEditor.tsx` (`onAction={reportDelete}`, the place for a temporary action logger), `EditorLayout.tsx` (`KeepUiOnHistory`, `ForgetFieldFocusOnSelect`), `use-block-actions.ts` (`selectParent`, `show`), `PhotoSlots.tsx`. Puck: the lines in Standing notes.

**Steps:**
- Start the stack as in `README.md` § AI Agents.
- Write a throwaway spec (not committed) using the editor fixtures: a page with a Section holding a Heading and an Image, and a Photos block with two Images, one of them empty.
- Instrument temporarily, without committing:
  - log every Puck action type with `recordHistory` and whether `data` changed identity;
  - log the `aria-live` region's text, in both the host and the canvas documents;
  - log the `history.index` and `histories.length` changes;
  - log the autosave PUTs.
- Run each scenario and watch Undo, the live region and saves:
  - a quick click on a block;
  - a press held 300 ms without moving;
  - "Select parent block" then a click on a child Image;
  - a selection through Layers;
  - a click on an empty photo slot in the canvas;
  - a click on a block while the main thread is busy. Simulate this by a press held past 200 ms or with CPU throttling via `page.context().newCDPSession` and `Emulation.setCPUThrottlingRate`.
- Answer these in Standing notes, replacing the guesses:
  - Does a press held 200 ms or more cause every occurrence?
  - Which action records the history entry: a `move` to a different index or zone, a `replace` from `resolveAndReplaceData`, or one of our `setUi` effects?
  - Does a save fire?
  - Can a quick click with no throttling reproduce it at all?
- If something other than the drag records the entry, add its fix as a step in Phase 3, with the file and function.
- Remove the instrumentation and the scratch spec. This commit changes only this plan and the log.

**Tests that matter:** None (research). The scenarios that reproduce become Phase 3's e2e tests.

**Done when:**
- Standing notes name the trigger and the recording dispatch, each backed by a logged run.
- Phase 3's steps cover every cause that was found.

**Verify:** None.

### Log (2026-12-06, `docs: find what turns a click into a drop in the page editor`)
- Shipped: findings only. Standing notes now give the cause, the recording dispatch and what doesn't reproduce; Phase 3's files, steps and tests follow from them.
- Instrumentation (removed):
  - an `onAction` wrapper logging type, `recordHistory`, move indexes and data identity;
  - a `usePuck` probe for `history.index` and length;
  - a MutationObserver on `[aria-live]` in both documents;
  - non-GET `/api/` requests from Playwright.
  Scratch spec on the `photoSlots` seed: Section(Heading, Image `/logo512.png`) and Photos(filled, empty). Five runs, all at 1440×900 unless noted.
- Results:
  - **Run 1.** Quick clicks on the Heading, the Image and the filled photo recorded only a plain `setUi` (`itemSelector`) with no history entry. So did "Select parent block" followed by a click, Layers rows and the empty slot. Presses held 250 and 300 ms started a drag that ended "dropped over droppable target <self>". Each dispatched `move` 1→1 in its own zone (no data change) and then `setUi` with `recordHistory: false`, so Undo stayed off. Throttling the CPU ×6 during a quick click didn't start a drag. ×20 applied before `open` timed out the editor load, so later runs throttled only around the click.
  - **Run 2.** The same self-drop happened when the block was already selected, for a press at (6, 6), with 3 px of jitter, on a filled or empty photo, and for a 600 ms hold. Quick clicks throttled ×20 and ×50 after `open` started no drag.
  - **Run 3.** The page had four filler sections above, viewports were 1440×900 and 1280×720, and the canvas zoom was below 1 in both. Results matched run 2, so the zoom isn't the cause. The issue's flow through `playwright-cli` at 1280×720, both by locator and by snapshot ref (Image → "Select parent block" → Image, then the empty slot's "Add a photo" button), didn't start a drag either.
  - **Run 4: the repro.** Holds of 195–240 ms, 3 presses each on the Image and the empty slot. At 195–210 ms, 21 of 24 presses ended "Draggable item X was dropped." with no "Picked up" and Undo on. At 215 ms it was 1 of 6, and from 220 ms on, 0 of 18. The log of a press that reproduced shows no `move`: `setUi` with `recordHistory: false` (drag start), then twice `setUi {itemSelector, isDragging}` with `recordHistory: true`, then history index 1 and length 2. `writes` was empty in every run.
  - **Run 5.** Quick body moves of 6 and 12 px, with no wait, released at once. In 12 of 12 the drag found a target and recorded nothing.
- Cause: the `movedToNewPosition` line in `onDragEnd` treats a null `thisPreview` as a move to another zone (see Standing notes). A real user's click lands in this window when the pointerup is handled ~200 ms after the pointerdown, for example while the main thread is busy with an upload or a dev-mode render. That explains why it showed up rarely and during the usability reruns.
- Differs from plan:
  - None of the listed scenarios reproduced on its own. A press "held past 200 ms" causes the bug only when it's released within ~15 ms of activation, so Phase 3's held-press test had to change: a 300 ms hold before the patch never turned Undo on.
  - Saves were never involved.
  - The cause is inside Puck's drag code rather than the app, so Phase 3 gets a second patch hunk (the `movedToNewPosition` guard) instead of an app fix. That covers touch, which keeps its delay. It doesn't change a Decision, but it widens the patch.
- Checked in the running app: everything above ran against the live stack (backend with the gcc-14.3.0 `LD_LIBRARY_PATH` from the Phase 1 log, Vite dev web). Not checked:
  - touch input;
  - pen input;
  - the Layers (outline) drag with a hold.
