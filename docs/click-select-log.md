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

## Phase 3: Patch Puck's drag start and lock it with e2e tests

**Goal:** A mouse click or press without movement never starts a drag. Selecting by click, through Layers or through "Select parent block" leaves Undo disabled and saves nothing. The patch is logged.

**Files:**
- Root `package.json` (`patchedDependencies`), `patches/` (new), `bun.lock`.
- The three Puck dist files in Standing notes: `otherDefault` and `movedToNewPosition`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PageEditor.tsx` (`DND`: the comment pointing to the patch).
- `Sinwy.WebFrontend/e2e/editor.e2e.ts` and `editor-fixtures.ts`: a press helper (mouse down at the block's centre, wait, up) and a reader for the host document's `aria-live` text. dnd-kit's live region is in the host, not the canvas.
- `README.md` § "Page editor spec" list.
- `docs/dependency-patches.md` (first log entry).

**Steps:**
- Follow `docs/dependency-patches.md`: spawn the upstream-research subagent for `@puckeditor/core`. Its question: a mouse press starts a drag after a 200 ms delay without movement; is there a configurable or changed activation, an issue or a PR? If a release fixes it, upgrade instead and skip the patch.
- **The patch.** In all three built files, `otherDefault` becomes distance-only (`Distance({ value: 5 })`), so mouse and pen start a drag only on movement. Leave `touchDefault` and the handle's `Distance({ value: 5 })` unchanged. Commit it with `bun patch --commit @puckeditor/core`.
- **The no-preview guard.** In the same patch and all three files, `movedToNewPosition` is false when `thisPreview` is null: with no preview, nothing moved. This covers touch, which keeps its 200 ms delay and can hit the same window.
- Make sure the patch reaches the running app: restart the dev server and clear Vite's dependency cache if pre-bundled Puck is stale. Check that the served module has the change.
- Add the one-line comment at `DND` in `PageEditor.tsx` naming the patch file.
- Write the two press tests first and run them before the patch is applied, to see them fail.
- Draft the upstream issue. Cover the problem, the repro (release right at the 200 ms activation) and the null-`thisPreview` cause in `onDragEnd`. Propose two fixes: guard `movedToNewPosition`, and make activation constraints configurable through `DndConfig` or make mouse distance-only. Show it to the user and post only on approval. Put the link, or "not posted", in the log.
- Add the log entry to `docs/dependency-patches.md` with the upstream links the subagent found.
- Add the new tests to the README spec list.

**Tests that matter (e2e, `editor.e2e.ts`; each starts on a freshly opened page with Undo disabled and status "Saved"):**
- **Release at activation:** five presses on an Image's body, each held 200 ms without moving, then released.
  - After each press, the Image is selected and Undo stays disabled.
  - The live region never says "was dropped".

  Before the patch, about 4 in 5 such presses turned Undo on (Phase 2 log).
- **Held press:** mouse down on a block's body for 300 ms without moving, then up.
  - The block is selected and Undo stays disabled.
  - The live region never says "Picked up" or "was dropped". Before the patch this always dragged onto itself.
  - No save goes out; the saved version is unchanged through `pages.saved`.

  Both press tests fail if the patch stops applying.
- The next three never reproduced in Phase 2. They guard against regressions and pass before the patch.
- **Select parent block:** select an Image inside a Section, click "Select parent block", then click the Image again. Undo stays disabled.
- **Layers:** select blocks through the Layers tab. Undo stays disabled.
- **Empty photo slot:** click an empty photo slot in the canvas. Undo stays disabled and nothing is announced as dropped.
- **Existing drag tests still pass:** dragging a drawer card, and moving a block by its handle and by its body.

**Done when:**
- Presses released at the 200 ms activation and presses held longer leave Undo disabled and announce no drop.
- `bun run verify` and `bun run test:editor` pass.
- The patch is logged with its upstream links.
- Issue #89's scope boxes are met.

**Verify:**
- **Seed:** a Professional org whose page has a Section (Heading and Image) and a Photos block with two Images, one empty. Use the e2e-test skill seeding. Nothing is simulated beyond its usual local email and Polar.
- **Flow and expected results:**
  1. Open the page in the editor. Undo is disabled and the status shows "Saved".
  2. Click the Heading, then press and hold the mouse on the Image for about half a second and release.
     - The Image is selected and Undo stays disabled.
     - There is no new page version row in the DB and no save request.
     - Then press the Image five times, holding each for 200 ms. Use `run-code` with `mouse.down`, `waitForTimeout(200)` and `mouse.up`. Undo stays disabled.
  3. Click "Select parent block", then click the Image. The Section is selected, then the Image; Undo stays disabled.
  4. Open Layers and click each block's row. Each block is selected in turn; Undo stays disabled.
  5. Click the empty photo slot. It is selected; Undo stays disabled.
  6. Drag the Heading below the Image by its body. It moves, Undo turns on and the page saves (a new version row).
- **Last step of the plan:**
  - Stop every dev server started during the plan's work, unless the user asked to keep it running.
  - Delete the scratch specs, screenshots, console logs and `.playwright-cli/` artifacts the plan created.

### Log (2026-12-06, `fix(web): make a click on a block select it, never drop it`)
- Shipped:
  - The patch `patches/@puckeditor%2Fcore@0.24.0.patch`, made with `bun patch` and registered in the root `package.json` and `bun.lock`. In `chunk-DQXMVPVM.mjs`, `index.js` and `no-external.js`, `otherDefault` is `Distance({ value: 5 })` only, and `movedToNewPosition` is false when `thisPreview` is null. Touch and the handle are unchanged.
  - The `DND` comment in `PageEditor.tsx` names the patch file.
  - A `clicks` seed in the spec's global setup, `press()` and `editor.recordAnnouncements()` in `editor-fixtures.ts`, and five tests in `editor.e2e.ts` › clicking. They cover a press released at 200 ms (×5), a 300 ms hold, "Select parent block", Layers rows and the empty photo slot.
  - The patch log entry in `docs/dependency-patches.md` and the README spec list.
- Upstream research (subagent): no release fixes it. 0.24.1, 0.24.2 (released 2026-11-23, not 2026-12-05 as the old standing note said) and the `0.24.3`/`0.25.0` canaries up to 2026-12-03 have the same `use-sensors.ts` and `onDragEnd`. No open PR touches them, and no issue asks for activation on movement or configurable sensors. Related: puck#1617 (open, a drop in place records history), puck#1630 (added the `movedToNewPosition` check), puck#1810 (`enableDragHandle`) and puck#1622. The links are in the patch log. The maintainer wants an issue opened from the template before a PR (puck#1904).
- Before the patch: the 200 ms press test failed on the first press (Undo enabled), and the 300 ms hold test failed with "Picked up draggable item intro-photo. / … was dropped over droppable target intro-photo". The other three passed.
- Differs from plan:
  - `bun patch --commit` also re-resolved the lockfile and bumped about 20 TanStack packages (react-router 1.170.46 → 1.171.0, react-query 5.107.1 → 5.108.6, …). I restored `bun.lock`, added only the `patchedDependencies` block and ran `bun install --frozen-lockfile`, which brought node_modules back to the locked versions.
  - The new tests have their own `clicks` seed, because the other Professional orgs are near their 5-page limit.
  - Layers doesn't expand a Section when it's selected, so the Layers test clicks "Expand" before reaching child rows.
  - The first full `test:editor` run failed 4 photo tests. That breakage came from `70093f9`, which serves photos as `<org>/<photo>/<width>.jpg`: the spec still expected `<org>/<file>.jpg`. I updated the four URL patterns.
  - In one run right after Vite's cache was cleared, the drawer-card drag dropped Services first instead of last. It passed 3 of 3 in a repeat and in both full runs. The log showed no Vite reload, so the cause is unknown; it may be a cold-start flake.
  - Upstream issue: drafted and shown to the user, not posted (it needs approval).
- Checked in the running app:
  - `bun run verify` exited 0.
  - `bun run test:editor`: 34 passed.
  - The served `.vite/deps/@puckeditor_core.js` has both changes.
  - Verify subagent (e2e-test skill, own `pro-org` seed): all 6 steps passed. A 500 ms hold and five 200 ms presses left Undo disabled, with no save request and the DB version unchanged. "Select parent block", every Layers row and the empty slot recorded nothing. A body drag of the Heading below the Image moved it, turned Undo on and saved once (version 2 → 3). No warnings or errors in the server log, the web log or the console.
  - Not checked: touch and pen input, and a Layers (outline) drag with a hold.
