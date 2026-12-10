# Photos add and remove log

Finished phases of [photos-add-remove-plan.md](photos-add-remove-plan.md).

## Phase 1: Add and remove photos from the Photos panel

**Goal:** with a Photos block selected, the panel adds a photo (up to 8) and opens the file picker for it, and removes any photo while two or more remain, with Undo.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/images.ts`: the limit constant and the new-photo shape helper, next to `photoSlots`/`rowShape`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/use-block-actions.ts`: `blockActions` gets `addPhoto` and `removePhoto`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/DeleteToast.tsx`: `reportDelete` / `onDelete` selection clearing.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts`: home for a pure "does this remove leave the selection valid" helper, if one is needed.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PhotoSlots.tsx`: the button, the limit text and the per-row Remove.
- Tests: `org-dashboard/tests/page-editor-images.test.ts`, `org-dashboard/tests/page-editor-actions.test.ts`, `Sinwy.WebFrontend/e2e/editor.e2e.ts` (`empty slots`).

**Steps:**
- `images.ts`: export the panel limit (8) and a pure helper that picks a new photo's shape from the row's photos (Default 1).
- `addPhoto(photosId)` refuses (returns null) when the block isn't a Photos or already holds 8. Otherwise it inserts an Image with a fresh `newBlockId("Image")` at the end of `<photosId>:items`, then replaces it with the row's shape (insert-then-replace, as in `duplicate`). It selects the new photo, scrolls to it and returns its id. One undo step.
- `removePhoto(id)` refuses when the photo is the last one in its Photos block. Otherwise it dispatches `remove` at the photo's selector, so the normal toast and Undo apply.
- Delete toast: keep the selection when the removed block was inside the selected block, and clear it as today in every other case (the selected block itself, a sibling, Layers deletes of unrelated blocks). Check in the browser what Puck's own `remove` does to an ancestor's selection, and record it in the log.
- `PhotoSlots.tsx`: put "Add another photo" under the list while the count is under 8, otherwise the limit text. Its click calls `addPhoto`, and when uploads are available it sets `target.current` to the new id and calls `fileInput.current?.click()` synchronously in the same handler. Give each row an icon Remove button named "Remove Photo N", shown only while 2 or more photos remain. Keep row height and the existing Add/Change accessible names.
- No schema, backend or storefront changes.

**Tests that matter:**
- Unit: the shape helper (all wide → Wide, mixed → Square, all empty → their shared shape). `addPhoto` refuses at 8 and on a non-Photos id, inserts at the end with the right shape and selects it. `removePhoto` refuses on the last photo. The selection rule: a remove inside the selected block keeps it; a remove of the selected block or of an earlier sibling clears it.
- E2E (in `empty slots`): from a page whose Photos holds two filled photos:
  - "Add another photo" adds the row "Photo 3 Empty", selects the new photo and opens a file chooser. The picked file lands in Photo 3 with a stored src and the row's shape. One Undo before uploading removes the slot entirely.
  - "Remove Photo 1" shows the Deleted toast and keeps Photos selected; the rows renumber, and Undo brings the photo back.
  - With 8 photos the Add button is gone and the limit text shows. With 1 photo no Remove shows.
  - `pages.saved` holds the right Image items in order.
  - A cancelled picker leaves one "Add a photo" slot on the canvas.

**Done when:**
- An owner can add a third photo and remove one from the panel without dragging, and both steps undo cleanly.
- `bun run verify` exits 0, and the new e2e test passes.

**Verify:** Seed a pro org with a draft page: a Section holding a Photos block with two filled photos. Open the page editor and click the Photos block.
1. The panel lists "Photo 1" and "Photo 2" (both "Change") and an "Add another photo" button.
2. Click "Add another photo". "Photo 3 Empty" appears, the new photo is selected, and the canvas shows three photos in one row (the third reads "Add a photo"). A file chooser opens.
3. Pick a JPEG. Photo 3 fills on the canvas. After autosave, the page's draft in the DB holds three Image items, all with the same `aspect`.
4. Reselect Photos and click "Remove Photo 1". The "Deleted …" toast shows, Photos stays selected, and the list reads "Photo 1", "Photo 2".
5. Click Undo. Three photos are back.
6. Publish. The live page shows three photos side by side.

Simulated: the file chooser is driven by Playwright. No email or Polar involved.

### Log (2026-12-10, `feat(web): add and remove photos from the Photos panel in the page editor`)
- Shipped: `PANEL_PHOTO_LIMIT` (8) and `newPhotoShape` in `images.ts`; `blockActions.addPhoto(photosId)` (insert-then-replace with the Image manifest defaults and the row's shape, selects the new photo, returns its id or null) and `removePhoto(id)` (a plain `remove`, refused on the last photo); `removeKeepsSelection` in `block-actions.ts` (also exports `findBlock`), which `reportDelete` uses so the toast skips clearing the selection when the removed block was inside the selected one; "Add another photo" / limit text and "Remove Photo N" icon buttons in `PhotoSlots.tsx`. Unit tests for all of it, and two e2e tests in `empty slots` (add with cancelled picker, Undo, upload and saved shapes; remove with toast Undo, renumbering, last-photo and 8-photo limits).
- Differs from plan: Puck's `remove` reducer was checked in its source (`removeAction` in `@puckeditor/core` dist) rather than only in the browser: it never touches `ui.itemSelector`, so a selected ancestor stays valid; the e2e confirms Photos stays selected. `scrollToBlock` now reads `globalThis.document?` so `addPhoto` runs in the DOM-less unit tests. In e2e, `editor.select("photos")` lands on Photo 1 (the photo fills the corner), so the tests select a photo and then "Select parent block".
- Checked in the running app: the whole Verify brief passed in a cold subagent run (seeded pro org, two-photo draft → add, upload, remove, Undo, publish; live page shows three photos side by side, draft and published content hold three `square` Images). The full editor e2e spec passed (41 tests). Not checked: the native OS file dialog (Playwright intercepts it). Notes from the run: the toast reads "Deleted Photo", not "Deleted Photo 1"; after a panel Remove, keyboard focus falls to `body` because the button leaves with its row.
