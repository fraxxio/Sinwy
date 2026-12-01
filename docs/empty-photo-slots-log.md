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
