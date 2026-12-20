# Issue 120 plan

Fix the page builder so that a Photos row with Original shape renders all photos at the same height, with each photo's width driven by its own aspect ratio rather than an equal grid fraction. Add a Compact / Regular / Tall height control to the Photos block so owners can tune the row height.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-120-log.md](issue-120-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Original Photos row: flex layout + height field | – | done | feat(web): Original Photos row flex layout and height control |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Row height.** Add a Height field (Compact / Regular / Tall) to the Photos block so the owner can tune it. Default is Regular. The field is always visible but only affects Original rows.
- **Phone side-by-side.** When `phoneLayout` is "row" (Side by side), the same fixed-height flex layout applies on mobile. Phone stacked is unaffected: photos display full-width at their natural ratio.

## Standing notes

All phases complete. See [issue-120-log.md](issue-120-log.md) for details.

---

## Phase 1: Original Photos row — flex layout + height field

**Goal:** A Photos row whose shape is Original renders photos side-by-side at a fixed, owner-chosen height with each photo's width from its natural aspect ratio; Square/Wide rows keep the existing grid layout unchanged.

**Files:**

- `Sinwy.Shared/types/page/blocks/blocks.ts` — Photos block definition; add `height` and `rowShape` fields.
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx` — `Photos` and `Image` renderers; add `PhotosRowCtx`, `PHOTO_ROW_FLEX`, `PHOTO_HEIGHTS`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/photo-row.ts` — `photosRowOf` returns object; extend `replace` to accept optional `rowShape`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/editor-fields.tsx` — `ShapeField.choose`; pass `aspect` as `rowShape` to `row.replace`.

**Steps:**

1. **Schema (`blocks.ts`).**
   Add two fields to the Photos block after `phoneLayout`:

   - `height`: `field.select` with options `compact | regular | tall`, default `"regular"`, display `"radio"`. Label `"Height"`.
   - `rowShape`: inline `CustomField` with `kind: "photos-row-shape"`, `custom: true`, `label: ""`, `default: "square"`, `schema: z.enum(["auto", "square", "wide"])`. Because no editor UI is registered for this kind (see Standing note), Puck silently omits it from the editor panel.

2. **Renderer context and layout constants (`blocks.tsx`).**

   Add at module scope, after the existing layout constants:
   - `const PhotosRowCtx = createContext<{ isOriginal: boolean; phoneLayout: "row" | "stack" }>({ isOriginal: false, phoneLayout: "stack" })`
   - `const PHOTO_ROW_FLEX = "flex gap-(--gap)"` (flex counterpart to `PHOTO_ROW`; reuses `PHOTO_GAPS`).
   - `const PHOTO_HEIGHTS = { compact: "h-48", regular: "h-64", tall: "h-80" }`.

   Import `createContext` and `useContext` from React (they are not currently imported).

3. **Photos renderer (`blocks.tsx`).**

   Replace the current `Photos` render function. Destructure `rowShape` and `height` from props. Determine `isOriginal = rowShape === "auto"`.

   Wrap `<Items>` in `<PhotosRowCtx.Provider value={{ isOriginal, phoneLayout }}>`.

   Compose the container class:
   - When `isOriginal`: `PHOTO_ROW_FLEX + PHOTO_HEIGHTS[height] + PHOTO_GAPS[gap]`. For stacked phone, also add `max-sm:flex-col max-sm:h-auto`.
   - When not `isOriginal`: current `PHOTO_ROW + PHOTO_GAPS[gap] + PHOTO_PHONE_LAYOUTS[phoneLayout]` (unchanged).

4. **Image renderer (`blocks.tsx`).**

   At the top of the `Image` render function call `useContext(PhotosRowCtx)` to get `{ isOriginal, phoneLayout }`.

   Compute `className`:
   - `isOriginal`: `"h-full w-auto rounded-xl object-cover"`. When `phoneLayout === "stack"`, also add `max-sm:w-full max-sm:h-auto`.
   - Otherwise: existing `"w-full rounded-xl object-cover"` + `ASPECTS[aspect]` (unchanged).

   For the `EmptyImage` fallback in the editor, pass `isOriginal ? "aspect-square" : ASPECTS[aspect]` as `className` so the placeholder has a visible size in flex mode.

5. **Extend `replace` (`photo-row.ts`).**

   Change the `replace` function signature to accept an optional second argument `rowShape?: "auto" | "square" | "wide"`. When present, spread `{ rowShape }` into `data.props` alongside the updated photos slot. Keep the dispatch as a single `"replace"` action.

6. **Sync `rowShape` on shape change (`editor-fields.tsx`).**

   In `ShapeField.choose`, when `row` exists (the photo is in a Photos block), pass the chosen `aspect` as the second argument to `row.replace`. Cast `aspect` to `"auto" | "square" | "wide"` (safe because those are the only Image aspect values). When `row` is null (single Image outside a Photos row), call `onChange(aspect)` as before — no `rowShape` to update.

**Tests that matter:**

- Original Photos row (2–4 photos): all photos share the same height; widths differ by natural ratio.
- Height selector: Compact/Regular/Tall changes the visible row height.
- Phone side-by-side + Original: same fixed-height flex layout on mobile viewports.
- Phone stacked + Original: photos stack vertically at full width and natural height on mobile.
- Square/Wide Photos rows: grid layout is completely unchanged.
- ShapeField: switching from Square to Original in a row dispatches a single history entry that sets all Image `aspect` props to `"auto"` and Photos `rowShape` to `"auto"`.
- ShapeField: switching from Original back to Square/Wide updates `rowShape` accordingly; row reverts to grid.
- Existing page with Original photos (rowShape absent → default "square"): loads as grid with no crash.

**Done when:**

- Original Photos row in the editor canvas and the served page shows all photos at the same height with widths from their aspect ratios.
- Compact / Regular / Tall selector changes the row height visibly.
- Square and Wide Photos rows look identical to their current rendering.
- `bun run verify` exits 0 with no new errors or warnings.

**Verify:** Open the org dashboard for a seeded organisation. Create or edit a page containing a Photos block. Upload two photos of different orientations (one landscape, one portrait); set the shape to Original. Confirm both photos are the same height and that widths follow each photo's aspect ratio. Change the Height to Compact and Tall and confirm the row height changes. Set "On a phone" to Side by side, switch the browser to a mobile viewport (≤ 639 px wide) and confirm the same fixed-height layout appears. Switch "On a phone" to Stacked and confirm the photos stack vertically at full width. Switch the shape back to Square and confirm the grid layout is restored (photos equal-width and cropped).
