# Photo shape log

Finished phases of the [photo shape plan](photo-shape-plan.md).


---

## Phase 1: A hand-picked Shape sets the whole Photos row

**Goal:** Picking a Shape on a photo in a Photos row sets it on every photo in the row in one undo step, and an upload into an all-Original row keeps Original.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/editor-fields.tsx`: `fieldOverrides.fieldTypes.select`; add a `ShapeField` component for `name === "aspect"`.
- `.../page-editor/image-field.tsx`: `useWriteImage`; pull its row lookup out so `ShapeField` shares it.
- `.../page-editor/images.ts`: `rowShape`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-images.test.ts`, `Sinwy.WebFrontend/e2e/editor.e2e.ts` (`photos` describe).

**Steps:**
- `ShapeField` renders the same Select as other selects. When the selected Image sits in a Photos row it writes `aspect` to every photo in the row with one row `replace`. Otherwise it calls `onChange` as today.
- Share the "which Photos row is this block in" lookup between `useWriteImage` and `ShapeField`. Keep it in `image-field.tsx` or a small sibling file, not in `shared/`.
- In a row, show the row line under Shape (Default 5). It is the slot Phases 2 and 3 add their lines to, so give it one place that picks which line shows.
- `rowShape` keeps `auto` when the row's photos all have `auto` (Default 1). It needs the uploaded slot's current aspect, so change its inputs as needed and keep its existing cases.

**Tests that matter:**
- Unit: `rowShape` keeps Original for an all-Original row and keeps every existing case.
- e2e: in a two-photo row, picking Original on photo 2 changes both photos' Shape; one Undo restores both; Redo, save and `pages.saved` show `auto` on both.
- e2e: an upload into an all-Original row leaves Original. The existing upload test still passes unchanged (the one-undo-step upload).

**Done when:**
- A Shape picked on any photo in a row shows on every photo of the row, on the canvas and saved, and one Undo takes it back.
- A Photo outside a Photos row changes alone, as before.

**Verify:** Seed `pro-org`, log in, and create a page through the API with a Section holding a Photos block with two uploaded landscape photos (Wide). In the editor: select photo 1 and set Shape to Square; both photos on the canvas turn square and photo 2's Shape reads Square with the row line under it. Undo once: both are Wide again. Set Shape to Original, save: `page_content` for the page has `"aspect":"auto"` on both Images. Upload a landscape photo into photo 2 from the settings panel: both stay Original. Add a Photo (single Image) in the Section, change its Shape: only it changes. Nothing simulated.

### Log (2026-12-11, `feat(web): set a hand-picked Shape on every photo in a Photos row`)
- Shipped: `photo-row.ts` with `photosRowOf`, shared by `useWriteImage` and the new `ShapeField` (`editor-fields.tsx`), which writes a picked Shape to every photo in a Photos row with one row `replace` and otherwise calls `onChange`. Picking the Shape every photo already has does nothing. The row line "Every photo in this row uses this shape." shows under Shape in a row, linked to the select with `aria-describedby`. `rowShape` gained the slot's current aspect and keeps `auto` for an all-Original row. Unit cases for that, and an e2e covering row pick, one Undo, Redo, save, upload into an Original row and a Photo outside the row.
- Differs from plan: the select's markup moved into a shared `SelectInput` so `ShapeField` renders the same Select. The row lookup sits in its own `photo-row.ts`, not in `image-field.tsx`, because `editor-fields.tsx` importing from `image-field.tsx` would form an import cycle. "All Original" counts empty slots too, since a row's photos share one Shape after this phase.
- Checked in the running app: the full Verify brief, run by a subagent against a seeded `pro-org` with real uploads. Square on photo 1 turned both photos square and photo 2 read Square with the row line. One Undo brought both back to Wide. Original saved `"aspect":"auto"` on both in `page_content`. An upload into photo 2 kept Original on both. A Photo added in the Section changed alone, with no row line. No console errors and no new server or web log warnings. `bun run verify` exit 0, `bun run test:editor` 46 passed.

---

## Phase 2: Say when an upload changes the Shape

**Goal:** After an upload changes the Shape of its photo or row, a line under the photo's Shape says what changed and why, and it goes away on Undo, a hand-picked Shape or another upload.

**Files:**
- `.../page-editor/image-field.tsx`: `useWriteImage` (~L32); it has the photo's `item.props.aspect` before and computes `aspect` after (row via `photosRowOf`, single photo via `shape`).
- `.../page-editor/images.ts`: a pure function that picks the notice's wording, next to `rowShape`.
- `.../page-editor/editor-fields.tsx`: `ShapeField`'s `lines` array; put the notice before `ROW_LINE`, and clear the record in its `choose`.
- `.../page-editor/PageEditor.tsx` (context next to `EditorUploadsContext`), `routes/_shell.pages.$id.edit.tsx` if the store is created with the uploads. `PhotoSlots.tsx` already writes through `useWriteImage`, so it needs no change unless the record needs its own call.
- Tests: `page-editor-images.test.ts`, `e2e/editor.e2e.ts` upload test (~L1513).

**Steps:**
- When a write changes any photo's aspect, record for the uploaded block its new `src`, its new aspect, whether it's in a row and whether the row's shape is the photo's own (`shapeFor`) or forced to Square. Keep it per editor session, keyed by block id, not saved.
- Show the notice only while the block's current `src` and `aspect` equal the record, so Undo hides it and Redo shows it again without extra bookkeeping. A hand-picked Shape or a new upload replaces or clears the record.
- Wording per Default 2. "Landscape", "portrait" and "square" follow `shapeFor` of the uploaded photo.
- The notice is the uploaded photo's only. Other photos in the row show the row line, not the notice.

**Tests that matter:**
- Unit: the wording function covers Photo outside a row, row taking the photo's shape, and row forced to Square.
- e2e (extend the upload test): the landscape upload into the square row shows the notice; Undo hides it and Redo shows it again, still one undo step; the portrait upload into the Wide row shows the "line up" notice; picking a Shape by hand hides it.

**Done when:**
- Every upload that changes a Shape says so under Shape, and one that changes nothing shows no notice.

**Verify:** Seed `pro-org`, page with a Section holding an empty two-photo Photos block (Square). Upload a 1600×900 photo into photo 1: Shape reads Wide with "Set to Wide for your landscape photo. The other photos in this row match."; both slots are Wide. Undo: notice gone, Square. Redo: back. Select photo 2: no notice, row line only. Upload a 900×1200 photo into photo 2: Shape Square and "Set to Square so the photos in this row line up."; photo 1 is Square too. Upload another 900×1200 into photo 1: Shape stays Square and no notice. Add a Photo outside the row and upload a 900×1200 photo: Original with its own notice. Nothing simulated.

### Log (2026-12-12, `feat(web): say under Shape when an upload changes a photo's Shape`)
- Shipped: `uploadNotice` in `images.ts` picks the wording (Default 2). `useWriteImage` records `{ src, aspect, line }` for the uploaded block in a new per-session store (`shape-notices.ts`, provided in `PageEditor`) when the write changed any photo's Shape, never for a block without `aspect` (Hero). Every write first clears the records of every photo in its row, so another upload in the row removes the notice. `ShapeField` shows the notice ahead of the row line while the block's `src` and `aspect` still equal the record, so Undo hides it and Redo shows it again; a hand-picked Shape clears the row's records. Unit cases for the three wordings; the upload e2e now checks the Wide notice, Undo/Redo, the row line only on photo 2, the "line up" notice, and a hand-pick hiding it (also after Undo of the pick).
- Differs from plan: the store sits in its own `shape-notices.ts` and is created with `useState` in `PageEditor`, not in the route, since nothing outside the editor needs it, and `editor-fields.tsx` can't import from `image-field.tsx`. The record stores the finished line instead of the inputs to the wording. The e2e waits 300 ms between the upload and the hand-pick: Puck debounces history by 250 ms (`store/slices/history.ts` in `@puckeditor/core` 0.24.0), and a pick sooner merged into the upload's undo step.
- Checked in the running app: the full Verify brief, run by a subagent against a seeded `pro-org` with real uploads. 1600×900 into photo 1 gave Wide with the row-match notice above the row line; Undo removed it and went back to Square; Redo brought both back. Photo 2 showed only the row line. 900×1200 into photo 2 gave Square on both with the "line up" notice. Another 900×1200 into photo 1 kept Square with no notice, and photo 2's notice was gone too. A Photo added outside the row got Original with "Set to Original for your portrait photo." Saved `page_content` had `square`, `square`, `auto`. No console errors and no server log warnings. `bun run verify` exit 0, `bun run test:editor` 46 passed.
