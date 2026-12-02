# Empty photo slots log

Finished phases of [empty-photo-slots-plan.md](empty-photo-slots-plan.md).


## Phase 1: Empty Image placeholder on the canvas

**Goal:** an empty Image slot in the editor canvas reads "Add a photo" with clear contrast on any section tone, and the storefront still renders nothing for it.

**Files:**
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `BLOCK_RENDERS.Image`, `Placeholder`, `ASPECTS`, `TONES`.
- `Sinwy.WebFrontend/src/shared/tests/page-document-view.test.ts`: the Photos render test.
- `Sinwy.WebFrontend/e2e/editor.e2e.ts`: `photos` describe.

**Steps:**
- Give Image its own empty state (a small component next to `Placeholder`, or a variant of it) with Default 1's wording and Default 3's colours; leave Services and Booking as they are.
- Keep the slot's shape (`ASPECTS[aspect]`) and the existing minimum height, so a row of empty squares looks like the photos it will hold.
- Make it fit narrow slots: the main line and icon always show; the second line hides when the slot is narrow (container query on the placeholder, not a viewport breakpoint, since the canvas is zoomed and photos share a row).
- Keep `puck.isEditing` as the only switch; nothing new on the storefront.

**Tests that matter:**
- Storefront: a Photos row with an empty Image renders no placeholder text ("Add a photo" absent) and no `<img>` for it.
- e2e (`photos`): a new Photos block shows "Add a photo" in both slots on the canvas; clicking that text selects the Image and the panel shows "Upload photo".

**Done when:**
- Both tests pass, and the placeholder is readable on Plain, Muted and Brand sections at Desktop and Phone widths (checked in the browser).

**Verify:** Seed `pro-org`, log in as its owner, create a page and open the editor. Add a Photos block (it lands in a Section). Each empty slot shows an image icon and "Add a photo" with the hint line at Desktop; switch to Phone and the slots still say "Add a photo". Set the Section's Background to Brand, then Muted: the placeholder stays readable. Click a slot's "Add a photo": the Image is selected and the panel shows the Photo field with "Upload photo". Publish anyway with the slots empty, open the storefront: no placeholder and no broken image where the slots are. Nothing is simulated except login.

### Log (2026-12-01, `feat(web): show "Add a photo" in empty photo slots in the page editor`)
- Shipped: `EmptyImage` in `blocks.tsx` for Image only (Services and Booking keep `Placeholder`): white card, 2px dashed `muted-foreground` border, ImagePlus icon, "Add a photo", hint "Click, then upload it on the right". Container queries on the card: hint shows from 9rem, larger icon and text from 12rem (the canvas is zoomed at Desktop, so wide slots needed bigger text), `text-xs` under 5rem. Storefront test adds an unsafe-`src` Image and asserts no "Add a photo". New e2e org `photoSlots` and test "a new Photos block asks for a photo in each slot…".
- Differs from plan: added `w-full`, because with `aspect-square` and auto width the `min-h-24` carried through the aspect ratio into a 96px minimum width, and four slots at Phone overlapped (the old placeholder had the same bug). With `w-full` a 54px-wide square slot is 54×96 rather than square: kept `min-h-24` as the plan asked, since a 54px square can't fit the icon and two lines.
- Checked in the running app (subagent, all pass): Desktop and Phone, Plain/Brand/Muted sections, four side by side at Phone (54px slots, 16px gaps, no overlap, hint hidden), clicking "Add a photo" selects the Image with "Upload photo" visible, publish anyway → storefront has no placeholder text and no `<img>` (also in server HTML). Findings: the brief's "lands in a Section" is wrong on an empty page (top level); a Section whose photos are all empty shows its tone as an empty band on the storefront; the publish dialog's "Visitors would see them as they are" is misleading for empty photos; the drop-zone highlight tint shows behind the cards' rounded corners in the editor (cosmetic).

## Phase 2: Photos panel: hint and photo list

**Goal:** with a Photos block selected, the settings panel tells the owner to click a photo, lists each slot as empty or set, and a button there selects that slot.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/EditorLayout.tsx`: `RightPanel`.
- New `page-editor/PhotoSlots.tsx` (the hint and list) and a pure helper for the rows (in `block-actions.ts` or `images.ts`), reading the selected Photos block's `items`.
- `use-block-actions.ts`: `show(id)` for the buttons.
- `shared/components/page-builder/urls.ts`: `imageSrc`, for "set".
- Tests: `src/modules/org-dashboard/tests/page-editor-images.test.ts` (or `page-editor-actions.test.ts`, next to the helper); e2e in the `photos` › `empty slots` describe of `e2e/editor.e2e.ts` (org `photoSlots`, so it doesn't need a new org).

**Steps:**
- Render the hint and list in `RightPanel` between `BlockToolbar` and `Puck.Fields`, only when the selection is a Photos block. Don't add a field to the manifest: the list is editor-only UI, not document data.
- Rows follow Default 4, in slot order, and update as photos are uploaded, removed, reordered or added (read from Puck state, not a copy).
- A row's button calls `show(id)`, so the Image is selected, the canvas scrolls to it and the panel switches to its Photo field.
- Hint wording along the lines of "Click a photo on the page, or pick one below, to add or change it."

**Tests that matter:**
- Helper: rows in slot order; a slot with an unsafe or empty `src` counts as empty, matching the canvas.
- e2e (`photos`): select a new Photos block; the panel shows the hint and "Photo 1 · Empty", "Photo 2 · Empty"; click "Add" on Photo 2, upload a JPEG; reselect Photos and Photo 2 shows as set while Photo 1 is still empty.

**Done when:**
- Both tests pass, and the list matches the canvas after an upload and after deleting one slot.

**Verify:** Seed `pro-org`, log in as its owner, open a page in the editor and add a Photos block. Select the Photos block itself (its padding, or Select parent from an Image): the panel shows the hint and two rows marked Empty above "Space between photos". Click Add on Photo 2: the canvas scrolls to and selects the second slot and the panel shows "Upload photo". Upload a local photo; select the Photos block again: Photo 2 shows a thumbnail and "Change", Photo 1 still "Empty". After autosave, `page_content` holds the uploaded `/api/files/pages/<orgId>/` URL in the second Image only, and `page_image` has its row. Nothing is simulated except login.

### Log (2026-12-02, `feat(web): list the Photos block's photos in the page editor's settings panel`)
- Shipped: `PhotoSlots.tsx` (region "Photos in this block") rendered in `RightPanel`'s scroll area above `Puck.Fields`, only for a selected Photos block; reads `selectedItem` from Puck state. Rows "Photo N", "Empty" or a 40px thumbnail, and an "Add"/"Change" button (accessible names "Add Photo 2", "Change Photo 2") calling `show(id)`. Pure helper `photoSlots` in `images.ts` (set = `imageSrc(src)` not null). Unit tests in `page-editor-images.test.ts`; e2e "the Photos panel lists each photo as empty or set…" in `photos` › `empty slots`, covering upload and deleting a slot.
- Differs from plan: none in behaviour. The e2e reselects Photos with Escape after a delete, because the delete toast (top-right) covers the panel's "Select parent block" button for its whole ~10s lifetime and has no reachable close button; that predates this phase.
- Checked in the running app (subagent, all pass): hint and two Empty rows above "Space between photos"; "Add Photo 2" selects the second slot and scrolls the canvas to it (tested with the canvas scrolled away); upload, then reselect shows Photo 2 with thumbnail and "Change", Photo 1 "Empty"; `page_content` has the `/api/files/pages/<orgId>/` URL in the second Image only, `page_image` has its row, file serves 200. Console and server logs clean. Findings outside scope: uploading into one slot also sets the empty slot's shape to Wide (intended: one shape per row); drawer "Add X" buttons are duplicated (known, tests use `.last()`).
