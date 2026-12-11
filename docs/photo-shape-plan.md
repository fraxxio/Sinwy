# Photo shape plan

An owner knows when the page editor picks a photo's Shape for them, and can see what a Shape crops (issue #101, found in #87's task 3 reruns). Today an upload into a Photos row silently switches the whole row's Shape, and a Wide crop cuts off the top and bottom of a photo with no hint. Done when a cold agent uploading photos of different shapes doesn't report a surprise about Shape or cropping.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photo-shape-log.md](photo-shape-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A hand-picked Shape sets the whole Photos row | – | done | `feat(web): set a hand-picked Shape on every photo in a Photos row` |
| 2 | Say when an upload changes the Shape | 1 | todo | |
| 3 | Show what the Shape crops | 1 | todo | |
| 4 | Usability rerun and cleanup (research) | 2, 3 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The upload notice is a line under Shape.** It sits under the uploaded photo's Shape field and shows while that photo's photo and Shape are still what the upload left. Undo, a hand-picked Shape or another upload removes it. No toast, and nothing new is saved.
- **The crop shows as a frame and a hint.** The settings panel's photo preview shows the whole photo with the part the Shape hides dimmed. When a lot is hidden, a line under Shape says what and suggests Original.
- **A hand-picked Shape follows the row.** Picking a Shape on any photo in a Photos row sets it on every photo in that row, as one undo step, the same as an upload does. A line under Shape says the row shares it. Original for a row shows every photo whole, at its own height.

### Defaults (not yet confirmed; change only if asked)

1. An upload into a row whose photos all have Original keeps Original (Original never crops, so it always fits). Other rows keep today's `rowShape` rule: Wide while every filled photo is landscape, otherwise Square.
2. The upload notice shows only when the upload changed the Shape of at least one photo, and never for a Hero background. Wording: "Set to Wide for your landscape photo. The other photos in this row match." / "Set to Square so the photos in this row line up." (the row couldn't take the new photo's shape) / "Set to Wide for your landscape photo." (a Photo outside a row). Use "portrait" and "square" for the other cases.
3. The crop hint shows when the Shape hides 10% or more of the photo's width or height: "Wide hides the top and bottom of this photo. Choose Original to show all of it." ("the sides" for a crop across). The dimmed frame shows for any crop of 1% or more.
4. The frame isn't shown while an upload is in progress, since the preview is then the new photo but the Shape is still the old one.
5. At most one row line and one notice or hint under Shape at a time, in this order: the upload notice, then the crop hint, then the row line ("Every photo in this row uses this shape."). The phase that adds the last line checks the panel doesn't read as a wall of text.
6. Out of scope: moving the crop (focal point), changing `shapeFor`'s thresholds, a Shape control on the Photos block itself, and the Hero background image.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Manifest.** Image's `aspect` select is labelled "Shape" (`Sinwy.Shared/types/page/blocks/blocks.ts` ~L116): `auto` "Original", `square` "Square", `wide` "Wide", default `wide`. Photos' slot `items` (~L211) allows only Image and defaults to two `square` Images. Hero's `image` (~L154) is also `field.image` but has no Shape.
- **Render.** `ASPECTS` in `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx` (~L135): `auto` none, `square` `aspect-square`, `wide` `aspect-video` (16:9). The Image render (~L263) uses `object-cover` with the default centred position, so the crop is centred and the same in the editor canvas and on the storefront.
- **Shape rules** (`page-editor/images.ts`): `shapeFor` gives Wide from ratio 1.3, Original under 0.8, else Square, so a 4:3 photo goes Wide and loses a quarter of its height (likely the "cut off the bottom" in the issue). `rowShape(uploaded, current, others)`: `auto` when `current` and every other photo's aspect are `auto` (empty slots included), else Wide/Square ignoring empty slots. `newPhotoShape` (used by Add in `use-block-actions.ts` ~L195) already keeps a shared `auto`.
- **Writing a photo.** `photosRowOf(puck, blockId)` (`page-editor/photo-row.ts`) returns `{ photos, replace(photos) }` for a block in a Photos row, else null; `replace` is one `dispatch({ type: "replace" })` of the Photos block: one undo step. `useWriteImage` (`image-field.tsx` ~L32) and `ShapeField` both use it. A replace of the row updates the selected photo's Shape select (the upload e2e asserts it). Callers: `ImageField.pick` (same file) and `PhotoSlots.upload` (`PhotoSlots.tsx`), both through `uploads.pick(key, file, write)` in `uploads.ts`, where `write(src, shape)` returns false when the block is gone.
- **Field overrides.** `fieldOverrides.fieldTypes.select` (`page-editor/editor-fields.tsx`) renders `ShapeField` for `name === "aspect"`, else `SelectInput` (shared). Puck syncs its field store in the `onChange` it passes, so a row dispatch that skips `onChange` relies on the replace updating the select, as above.
- **Shape lines.** `ShapeField` builds `lines` (today only `ROW_LINE`, when `photosRowOf` finds a row) and renders them in one `div` under the select that the trigger's `aria-describedby` points to. Phases 2 and 3 add the notice or hint to that array, ahead of the row line (Default 5).
- **Settings preview.** `ImageField` (`image-field.tsx` ~L148) shows the photo as `<img class="max-h-48 w-full object-contain">` inside `section[aria-label="Photo preview"]`; the shown image is the upload's blob preview while busy, else `value`. Web addresses work too, so natural size comes from the loaded `<img>`.
- **Context.** `EditorUploadsContext` is provided in `PageEditor.tsx` (~L74); uploads are created in `routes/_shell.pages.$id.edit.tsx` (~L198). Anything the editor tracks per block but doesn't save goes next to it.
- **Tests.** Unit: `src/modules/org-dashboard/tests/page-editor-images.test.ts` (`shapeFor`, `rowShape`, `newPhotoShape`). e2e: "a Shape picked on one photo sets the whole Photos row…" (after the upload test) seeds filled photos with `src: "/logo512.png"`, picks an option with `shape.click()` then `page.getByRole("option", { name, exact: true })`, and reads shape on the canvas with `toHaveClass(/aspect-video/)`. `bun run verify` doesn't run the editor e2e: run `bun run test:editor` (Playwright) with `bun run start:server` (:3001) and `bun run start:web` (:3000) up. The `photos` describe in `e2e/editor.e2e.ts` has `emptyPhoto(id)` and `jpeg(page, w, h)`; the upload test (~L1513, "a photo from the device fills an Image with a fitting shape in one undo step…") reads Shape with `editor.settings.getByRole("combobox", { name: "Shape" })` and covers the one-undo-step upload. The `empty slots` describe (~L1850) covers Add with the row's shape. Fixtures: `editor.canvas`, `editor.settings`, `editor.selected`, `editor.button(name)`, `editor.save()`, `pages.create`, `pages.saved`.
- **Running app** (from the #87 plan). NixOS: `export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` before `start:server`, `test:editor` and `dev:*`, or `sharp` fails to load. The first `test:editor` after a cold backend start can time out in global setup's seed; rerun. Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `bun run dev:login-as`. Image blocks can't be top-level; seed them inside a Section or Photos. Saved content is in `page_content`, uploads in `page_image`. To add a Photo outside a row, select the Section before Add (with Photos selected, Add appends to the row); the drawer has two "Add Photo" buttons and scripts must click `.last()`. A scratch Playwright script must launch with `executablePath` from `.playwright/cli.config.json`, and a scratch API script must send `origin: http://localhost:3000` with the session cookie.
- **Task 3 method** (from #80 and #87). Cold agent with the `e2e-test` skill, owner wording, no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API; draw the photos in Chromium. Score ease 1 to 5 and record dead ends. #87's two runs both scored 4; both reported Shape switching to Wide on its own.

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

---

## Phase 3: Show what the Shape crops

**Goal:** The settings panel's photo preview dims the part of the photo its Shape hides, and a line under Shape names it and suggests Original when 10% or more is hidden.

**Files:**
- `.../page-editor/images.ts`: a pure crop function (photo width and height plus shape gives the hidden side and fraction).
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `ASPECTS`; export the shape ratios (square 1, wide 16/9) next to it so the crop function and the render can't drift.
- `.../page-editor/image-field.tsx`: the preview in `ImageField` (~L148–178); read the photo's natural size on load and the selected block's `aspect`.
- `.../page-editor/editor-fields.tsx`: `ShapeField`'s line slot for the crop hint.
- Tests: `page-editor-images.test.ts`, `e2e/editor.e2e.ts`.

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

---

## Phase 4: Usability rerun and cleanup (research)

**Goal:** Two cold task 3 runs with photos of different shapes report no surprise about Shape or cropping, or the remaining surprises are filed.

**Files:** None to change unless a run finds a small fix within the decisions above. This plan and its log, `docs/user-flow-map.md` (check whether it now covers the editor).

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
