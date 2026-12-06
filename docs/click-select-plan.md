# Click selects, never drops plan

In the page builder, a click on a block can turn into a drag and drop ([#89](https://github.com/fraxxio/Sinwy/issues/89)). The screen-reader region then announces "Draggable item Image-<id> was dropped", and Undo turns on with no visible change. This plan sets rules for patching dependencies, finds what records the Undo entry, then patches Puck so that a mouse press becomes a drag only once the pointer moves. When it ships, a plain click on a block selects it and changes nothing.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [click-select-log.md](click-select-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Rules and log for dependency patches | – | done | `docs: add rules and log for dependency patches` |
| 2 | Reproduce and find what records the Undo entry (research only) | – | done | `docs: find what turns a click into a drop in the page editor` |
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
- **The cause (reproduced in Phase 2).** The mouse `Delay` (200 ms) starts the drag with no pointermove. A release in the next ~0–15 ms ends the drag before dnd-kit has a target or Puck has a preview. `onDragEnd` then computes `movedToNewPosition` as `initialSelector.zone !== thisPreview?.zone`, which is true when `thisPreview` is null. So its last `setUi` (`itemSelector`, `isDragging`) goes out with `recordHistory: true`. No `move` runs, data identity doesn't change, and history goes to index 1, which turns Undo on. The host document's live region says "Draggable item X was dropped." with no "Picked up". See the Phase 2 log.
- **What doesn't record anything:**
  - a press held 220 ms or more: it drags onto itself ("… was dropped over droppable target X") and the `move` goes to the same index;
  - quick clicks, including with CPU throttling ×6–×50;
  - "Select parent block", Layers rows, and clicks on the empty photo slot;
  - quick 6–12 px moves, because distance activation always finds a target.
  None of the app's own `setUi` dispatches records anything.
- **No save fires in any of these cases.** The data never changes, so autosave sends nothing. Only Undo and the announcement are wrong.
- **`movedToNewPosition`** is at `chunk-DQXMVPVM.mjs:5202`, `index.js:13004` and `no-external.js:13004`.
- **`bun patch`.** `bun patch <pkg>` makes an editable copy in `node_modules`. `bun patch --commit <pkg>` writes `patches/<pkg>@<version>.patch` and adds `patchedDependencies` (keyed by exact version) to the root `package.json` and the lockfile. Bun reads `patchedDependencies` only from the root `package.json`. If the patch doesn't apply, the commit fails and changes nothing; `--dry-run` runs the checks without writing anything.
- **`bun run verify` on this NixOS box:** server tests fail with sharp `ERR_DLOPEN_FAILED: libstdc++.so.6` unless a 64-bit `gcc-*-lib/lib` from `/nix/store` is put on `LD_LIBRARY_PATH` (some store copies are 32-bit). See the Phase 1 log.
- **Editor e2e spec.** `bun run test:editor` runs `Sinwy.WebFrontend/e2e/editor.e2e.ts` against the running stack; it isn't part of `bun run verify`. `README.md` § "Page editor spec" lists what the spec covers. In `e2e/editor-fixtures.ts`: `drag()` moves 10 px first, then in steps; `editor.select(id)` clicks at (6, 6); `editor.button("Undo")` and `editor.status` are ready to use. Seeds per describe block are set with `test.use({ seed })` (`photoSlots` has empty photo slots).

---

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
