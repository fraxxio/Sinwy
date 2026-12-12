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

## Phase 3: Show what the Shape crops

**Goal:** The settings panel's photo preview dims the part of the photo its Shape hides, and a line under Shape names it and suggests Original when 10% or more is hidden.

**Files:**
- `.../page-editor/images.ts`: a pure crop function (photo width and height plus shape gives the hidden side and fraction), next to `uploadNotice`; reuse its `SHAPE_NAMES` for the hint's wording.
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `ASPECTS`; export the shape ratios (square 1, wide 16/9) next to it so the crop function and the render can't drift.
- `.../page-editor/image-field.tsx`: the preview in `ImageField` (~L180–205); read the photo's natural size on the `<img>` load and the selected block's `aspect` with `usePuck`.
- `.../page-editor/editor-fields.tsx`: `ShapeField` (~L210) puts the hint in the notice's slot, `[uploaded || hint, inRow && ROW_LINE]`. `ShapeField` and `ImageField` are separate fields, so the natural size the frame uses has to reach `ShapeField`: a small store keyed by `src` in its own file (like `shape-notices.ts`, provided in `PageEditor`), written by the preview's load.
- Tests: `page-editor-images.test.ts`, `e2e/editor.e2e.ts` (the `photos` describe's `jpeg(page, w, h)`).

**Steps:**
- Draw the frame only for blocks with an `aspect` field (not Hero), not while busy (Default 4), and only for crops of 1% or more. The dimmed parts are decorative (`aria-hidden`); the hint line carries the meaning.
- Size the frame from the photo as drawn (`object-contain`), centred like the render's `object-cover`.
- The crop hint follows Default 3 and Default 5's order; it reads the same natural size the frame uses, so both appear together. Both update at once when the Shape changes.

**Tests that matter:**
- Unit: 16:9 in Wide hides nothing; 4:3 in Wide hides 25% top and bottom; portrait in Square hides top and bottom; a panorama in Square hides the sides; Original hides nothing.
- e2e: a 1200×900 upload into a Photo shows "Wide hides the top and bottom of this photo…"; choosing Original removes it. A 1600×900 upload shows no hint.

**Done when:**
- For any photo and Shape, the panel shows what the live page hides, and suggests Original when a lot is hidden.

**Verify:** Seed `pro-org`, page with a Section holding a Photos block with two empty photos. Upload a 1200×900 photo into photo 1: Shape Wide, the preview shows a band dimmed top and bottom, and the hint names the top and bottom. Compare with the canvas and, after publishing, the storefront: the same part is cut off. Choose Original: frame and hint go, both photos show whole. Upload a 3000×800 panorama into a single Photo, set Square: the sides are dimmed and the hint says "the sides". With the notice, crop hint and row line all due, check the panel shows only what Default 5 allows. Nothing simulated.

### Log (2026-12-12, `feat(web): dim what a photo's Shape crops in the settings preview and name it under Shape`)
- Shipped: `SHAPE_RATIOS` (square 1, wide 16/9) exported next to `ASPECTS` in `blocks.tsx`. `cropOf(width, height, shape)` and `cropHint(shape, crop)` in `images.ts` (frame from 1%, hint from 10%). A per-session `photo-sizes.ts` store (natural size by `src`, provided in `PageEditor`, read with `usePhotoSize`), written by the preview `<img>`'s load. `ImageField`'s preview is now `PhotoPreview`: once the size is known its wrapper takes the photo's own aspect ratio (`width: min(100%, 12rem × ratio)`), so the frame is a plain inset box (`data-crop`, `aria-hidden`) whose 100vmax box-shadow dims the rest; no frame while busy. `ShapeField` shows `[uploaded || hint, inRow && ROW_LINE]`. Unit cases for `cropOf`/`cropHint`; a new e2e (`photos › crop`, own `photoCrops` seed) covers no frame while uploading, the frame's box (75% of the preview's height, centred), the hint, Original removing both, 1600×900 with no hint, the notice winning over the hint, and Square on 1200×900 naming the sides.
- Differs from plan: the e2e seeds one Photo as Wide, since an upload that changes the Shape shows the upload notice instead of the hint (Default 5); the plan's "1200×900 upload shows the hint" only holds when the Shape doesn't change. The test got its own seeded org because the `photos` org's 5 Pro pages were used up. The crop hint still shows during an upload (for the photo on the page, which is what the page shows); only the frame is hidden then (Default 4). Hiding the hint too would need `ShapeField` to read the uploads store across the `image-field.tsx` cycle; not done.
- Checked in the running app: the full Verify brief, run by a subagent against a seeded `pro-org` with real uploads of banded test photos. 1200×900 in the row: notice plus row line (hint held back), frame `top and bottom` at 12.5% each edge; the canvas (448×252, cover, centred) and the published storefront both cut exactly bands 1 and 8, matching the frame. Hand-picking Square then Wide showed the hint plus the row line only. Original removed frame and hint; canvas and storefront showed both photos whole at 4:3. The 3000×800 panorama in a single Photo set to Square dimmed the sides (inset 36.7%) with "Square hides the sides…", matching the canvas. With a delayed upload request the frame was absent while "Uploading…" showed. No console errors, no server/web log warnings. Seen: the hint describes the old photo during a slow upload (above); a 1 px tinted line at the storefront photo's top edge from resampling, not a crop mismatch. `bun run verify` exit 0, `bun run test:editor` 47 passed.

---

## Phase 4: Usability rerun and cleanup (research)

**Goal:** Two cold task 3 runs with photos of different shapes report no surprise about Shape or cropping, or the remaining surprises are filed.

**Files:** None to change unless a run finds a small fix within the decisions above; the Shape code is `page-editor/images.ts` (`cropOf`, `cropHint`, `uploadNotice`), `editor-fields.tsx` (`ShapeField`) and `image-field.tsx` (`PhotoPreview`, `useWriteImage`). This plan and its log, `docs/user-flow-map.md` (check whether it now covers the editor).

**Steps:**
- Run the task 3 method from the standing notes twice, each with a fresh cold agent. Draw a 4:3 landscape, a 3:4 portrait and a 16:9 photo, so the row must pick a shape and something gets cropped.
- Ask the agent afterwards, without leading, what surprised it about how the photos looked. Score ease 1 to 5 and record dead ends.
- A finding outside the decisions becomes an issue, filed only with the product owner's OK.
- Last step: stop every dev server started for this plan unless the product owner asked to keep it, and delete the scratch scripts, drawn photos, screenshots and logs the plan's work made.

**Tests that matter:**
- None new; `bun run verify` and `bun run test:editor` pass on the final tree.

**Done when:**
- Both runs publish two photos side by side and neither reports a surprise about Shape or cropping, or each one is filed.
- The plan and log are closed and the temporary files are gone.

**Verify:** Seed `pro-org` and publish a "Home" page with no photos through the API. The cold agent gets only the task wording and the photo folder. Afterwards: the storefront shows the photos side by side, `page_content` of the published version has two `/api/files/pages/<orgId>/` URLs and the Shape the agent ended with, and `page_image` has the rows. Nothing simulated.

### Log (2026-12-12, `docs: rerun the photo Shape usability task and close the photo shape plan`)
- Shipped: no code. Two cold task 3 runs (general-purpose agents with the `e2e-test` skill, owner wording only, each on a fresh `pro-org` with an empty published "Home" seeded through the API), with a 4:3, a 3:4 and a 16:9 salon photo drawn in Chromium (lamps along the top, a WELCOME mat on the floor). Both published two photos side by side, ease 4 and 4. Run 1 used 16:9 + 3:4: the row went Wide, then Square on the second upload, published Square. Run 2 used 16:9 + 4:3: Wide, saw the crop hint on photo 2, tried Original, found it uneven and went back to Wide. Asked afterwards, without leading, what surprised them about how the photos looked: run 1, the second upload re-cropped the first photo it hadn't touched ("I had lost some control"), and the lamp crop it had only half noticed in the preview; run 2, the empty slot turning into a wide strip, the crop barely visible on the small canvas but obvious live, Original looking lopsided. Dead ends: clicking a Pages row (only the title links), a generic "Add" that matched the Add tab or "Add Hero", and moving from Photo 1 to Photo 2 through "Select parent block". Filed with the product owner's OK: #118 (row Shape change re-crops untouched photos, notice only under the uploaded one), #119 (the upload notice hides the crop hint, Default 5), #120 (Original row at uneven heights), #121 (only a page's title opens it; editor is a second step), #122 (storefront org name crowds and misaligns with the first block). Also seen: the storefront's Sinwy header (already #97). `docs/user-flow-map.md` didn't cover the editor; added §13 Pages and the page editor.
- Differs from plan: Done when's "neither reports a surprise" didn't hold; each surprise is filed instead, as the plan allows. The product owner chose to file the crop-hint finding (#119) rather than change Default 5 in this phase.
- Checked in the running app: both runs end to end in Chromium, real uploads. Afterwards, run 1's published `page_content` (version 6) has two `/api/files/pages/<orgId>/` URLs with `aspect` `square`, run 2's (version 8) two with `wide`; both orgs have the two `page_image` rows, and both storefronts serve the photos (agents checked desktop and 390px logged out, no console errors). `bun run test:editor` 47 passed; `bun run verify` exit 0. Afterwards: both dev servers stopped; deleted the plan's scratch files (`/tmp/photo-shape*` from every phase, `/tmp/sinwy-*.log`) and this phase's `.playwright-cli` page snapshots, console logs and auth states.
