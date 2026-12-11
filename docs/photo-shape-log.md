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
