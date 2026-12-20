# Issue 114: Block bar covers adjacent content — log

Finished phases. See [issue-114-plan.md](issue-114-plan.md) for the current plan.

---

## Phase 1: Fix bar placement in `useCornerPlacement`

**Goal:** The action bar never covers content that belongs to another block, in every viewport and nesting level.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx` — `useCornerPlacement` function (lines 170–229), specifically the `fits` condition (lines 186–188) and the `top` branch for `!fits` (lines 199–200).

**Steps:**
1. Change the `fits` condition from `bar.offsetHeight / zoom + inset <= box.height` to `bar.offsetHeight / zoom <= box.height / 2`. Drop `inset` from the bar side and check against half the block height. The horizontal scroll check (`bar.scrollWidth <= bar.clientWidth`) stays.
2. In the `!fits` branch, before computing `top`, read `block.previousElementSibling?.getBoundingClientRect().bottom`. Use it as the floor: `Math.max(box.top - inset - height, prevBottom ?? 0)`. Keep the existing ceiling `box.bottom - height` unchanged.
3. Run `bun run verify` and confirm it exits 0.

**Tests that matter:**
- Bar for the first block in a zone (no previous sibling): must not clip to a negative `top`, must not throw.
- Bar inside a nested column zone: `previousElementSibling` must be another block in the same column, not an element from a neighbouring column or the parent block.
- Short heading (~36 px) with `zoom < 1` (Phone preview): bar must end up above the block, not covering it.

**Done when:**
- `bun run verify` exits 0.
- In the browser, selecting the bottom heading in a two-heading column in Phone preview shows the bar floating between the headings, not covering the upper one.

**Verify:** Open the page editor on any org's page. Switch to Phone preview. Add a Columns block with a single column; inside it add two Heading blocks ("Address" and "Phone"). Select the lower heading ("Phone"). The bar ("Columns · Address › Heading" in the breadcrumb) must appear between the two headings, not covering "Address". Also select the upper heading ("Address") — its bar must appear above it (or inside it if the viewport is large enough), never covering content above the canvas boundary. No change in behaviour at Desktop viewport (headings are taller).

### Log (2026-12-20, `fix(web): block bar no longer covers adjacent blocks in page editor`)

- Shipped: Changed `fits` to `bar.offsetHeight / zoom <= box.height / 2` (drop `inset` from bar side, check against half block height). In the `!fits` branch, clamped `top` floor to `block.previousElementSibling?.getBoundingClientRect().bottom ?? 0` so the bar floats in the gap rather than covering the sibling above.
- Differs from plan: none.
- Checked in the running app: Phone preview with two headings in a Columns block — lower heading selected shows bar floating exactly between the two headings (bar top=sibling bottom); upper heading selected shows bar clamped just below canvas top. Desktop viewport unchanged (bar still inside block, same as before). All three e2e scenarios pass.
