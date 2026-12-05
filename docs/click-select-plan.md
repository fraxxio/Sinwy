# Click selects, never drops plan

In the page builder, a click on a block can turn into a drag and drop ([#89](https://github.com/fraxxio/Sinwy/issues/89)). The screen-reader region then announces "Draggable item Image-<id> was dropped", and Undo turns on with no visible change. This plan sets rules for patching dependencies, finds what records the Undo entry, then patches Puck so that a mouse press becomes a drag only once the pointer moves. When it ships, a plain click on a block selects it and changes nothing.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [click-select-log.md](click-select-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Rules and log for dependency patches | – | done | `docs: add rules and log for dependency patches` |
| 2 | Reproduce and find what records the Undo entry (research only) | – | todo | |
| 3 | Patch Puck's drag start and lock it with e2e tests | 1, 2 | todo | |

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

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Puck 0.24.0 drag start** (`lib/dnd/use-sensors.ts`, compiled). Touch: `Delay({ value: 200, tolerance: 10 })`. Mouse not on a handle, and pen (`otherDefault`): `Delay({ value: 200, tolerance: 10 })` or `Distance({ value: 5 })`, whichever comes first. A mouse press on the drag handle: `Distance({ value: 5 })`, passed as `mouse` by `DragDropContext`. The same `useSensors` also serves the Layers (outline) drag.
- **`otherDefault` is defined in three built files** under `node_modules/.bun/@puckeditor+core@0.24.0+779998233f5107a2/node_modules/@puckeditor/core/dist/`: `chunk-DQXMVPVM.mjs:647` (ESM, what Vite loads), `index.js:6222` and `no-external.js:6222` (CJS). Patch all three.
- **0.24.2 is the latest release (2026-12-05) and has the same `otherDefault`**, in `chunk-EZWWOJVC.mjs`. Chunk file names change on every release, so a patch never carries over to an upgrade and has to be made again.
- **Puck's `dnd` prop** (`DndConfig`) accepts only `disableAutoScroll`, `disableOutlineDrag`, `enableDragHandle` and `behavior`. It has no way to set activation constraints. The app passes `{ enableDragHandle: true }` (`PageEditor.tsx`, `DND`).
- **The announcement text** comes from `@dnd-kit/dom` 0.4.0's default `Accessibility` announcements; Puck passes `defaultPreset.plugins` unchanged. "Draggable item X was dropped." (no "over droppable target", no "cancelled") means the drag ended uncancelled with no target.
- **Puck's drop commit** (`DragDropContext` `onDragEnd`, `chunk-DQXMVPVM.mjs` ~5133–5220). If the drag isn't cancelled and the target isn't `void`, it commits the preview: `moveComponent` dispatches `move` with `recordHistory: false`, then runs `resolveAndReplaceData(…, "move")`. Then a `setUi` runs with `recordHistory: movedToNewPosition`. `moveAction` returns the state unchanged when source equals destination. `resolveAndReplaceData` dispatches `replace`, which is recorded by default, only when `resolveComponentData` reports `didChange`. No block config in the app defines `resolveData`.
- **Puck history.** `record` is debounced 250 ms. `setUi`, `set`, `setData`, `registerZone` and `unregisterZone` are recorded only when `recordHistory: true`. `hasPast` is `index > 0`. Other app code that dispatches on a selection change: `KeepUiOnHistory` and `ForgetFieldFocusOnSelect` in `EditorLayout.tsx`, and `blockActions().selectParent` and `show` in `use-block-actions.ts` (a plain `setUi`).
- **`bun patch`.** `bun patch <pkg>` makes an editable copy in `node_modules`. `bun patch --commit <pkg>` writes `patches/<pkg>@<version>.patch` and adds `patchedDependencies` (keyed by exact version) to the root `package.json` and the lockfile. Bun reads `patchedDependencies` only from the root `package.json`. If the patch doesn't apply, the commit fails and changes nothing; `--dry-run` runs the checks without writing anything.
- **`bun run verify` on this NixOS box:** server tests fail with sharp `ERR_DLOPEN_FAILED: libstdc++.so.6` unless a 64-bit `gcc-*-lib/lib` from `/nix/store` is put on `LD_LIBRARY_PATH` (some store copies are 32-bit). See the Phase 1 log.
- **Editor e2e spec.** `bun run test:editor` runs `Sinwy.WebFrontend/e2e/editor.e2e.ts` against the running stack; it isn't part of `bun run verify`. `README.md` § "Page editor spec" lists what the spec covers. In `e2e/editor-fixtures.ts`: `drag()` moves 10 px first, then in steps; `editor.select(id)` clicks at (6, 6); `editor.button("Undo")` and `editor.status` are ready to use. Seeds per describe block are set with `test.use({ seed })` (`photoSlots` has empty photo slots).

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

---

## Phase 3: Patch Puck's drag start and lock it with e2e tests

**Goal:** A mouse click or press without movement never starts a drag. Selecting by click, through Layers or through "Select parent block" leaves Undo disabled and saves nothing. The patch is logged.

**Files:**
- Root `package.json` (`patchedDependencies`), `patches/` (new), `bun.lock`.
- The three Puck dist files in Standing notes.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PageEditor.tsx` (`DND`: the comment pointing to the patch).
- `Sinwy.WebFrontend/e2e/editor.e2e.ts` and `editor-fixtures.ts`.
- `README.md` § "Page editor spec" list.
- `docs/dependency-patches.md` (first log entry).
- Any files Phase 2 adds.

**Steps:**
- Follow `docs/dependency-patches.md`: spawn the upstream-research subagent for `@puckeditor/core`. Its question: a mouse press starts a drag after a 200 ms delay without movement; is there a configurable or changed activation, an issue or a PR? If a release fixes it, upgrade instead and skip the patch.
- **The patch.** In all three built files, `otherDefault` becomes distance-only (`Distance({ value: 5 })`), so mouse and pen start a drag only on movement. Leave `touchDefault` and the handle's `Distance({ value: 5 })` unchanged. Commit it with `bun patch --commit @puckeditor/core`.
- Make sure the patch reaches the running app: restart the dev server and clear Vite's dependency cache if pre-bundled Puck is stale. Check that the served module has the change.
- Add the one-line comment at `DND` in `PageEditor.tsx` naming the patch file.
- Apply any additional fix Phase 2 found.
- Draft the upstream issue (problem, repro, proposed fix: make activation constraints configurable through `DndConfig`, or make mouse distance-only). Show it to the user and post only on approval. Put the link, or "not posted", in the log.
- Add the log entry to `docs/dependency-patches.md` with the upstream links the subagent found.
- Add the new tests to the README spec list.

**Tests that matter (e2e, `editor.e2e.ts`; each starts on a freshly opened page with Undo disabled and status "Saved"):**
- **Held press:** mouse down on a block's body for 300 ms without moving, then up.
  - The block is selected and Undo stays disabled.
  - No save goes out; the saved version is unchanged through `pages.saved`.
  - The `aria-live` region never contains "was dropped".

  This test also fails if the patch stops applying.
- **Select parent block:** select an Image inside a Section, click "Select parent block", then click the Image again. Undo stays disabled.
- **Layers:** select blocks through the Layers tab. Undo stays disabled.
- **Empty photo slot:** click an empty photo slot in the canvas. Undo stays disabled and nothing is announced as dropped.
- **Existing drag tests still pass:** dragging a drawer card, and moving a block by its handle and by its body.

**Done when:**
- Every scenario Phase 2 reproduced now leaves Undo disabled and saves nothing.
- `bun run verify` and `bun run test:editor` pass.
- The patch is logged with its upstream links.
- Issue #89's scope boxes are met.

**Verify:**
- **Seed:** a Professional org whose page has a Section (Heading and Image) and a Photos block with two Images, one empty. Use the e2e-test skill seeding. Nothing is simulated beyond its usual local email and Polar.
- **Flow and expected results:**
  1. Open the page in the editor. Undo is disabled and the status shows "Saved".
  2. Click the Heading, then press and hold the mouse on the Image for about half a second and release. The Image is selected; Undo stays disabled; there is no new page version row in the DB and no save request.
  3. Click "Select parent block", then click the Image. The Section is selected, then the Image; Undo stays disabled.
  4. Open Layers and click each block's row. Each block is selected in turn; Undo stays disabled.
  5. Click the empty photo slot. It is selected; Undo stays disabled.
  6. Drag the Heading below the Image by its body. It moves, Undo turns on and the page saves (a new version row).
- **Last step of the plan:**
  - Stop every dev server started during the plan's work, unless the user asked to keep it running.
  - Delete the scratch specs, screenshots, console logs and `.playwright-cli/` artifacts the plan created.
