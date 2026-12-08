# Block toolbar plan

In the page builder, the floating toolbar of a selected block sits over the end of the block above it, its "select parent" action is a bare up-arrow, and its label switches between "Photos" and "Photo" with nothing to say which is the whole block ([#98](https://github.com/fraxxio/Sinwy/issues/98)). This plan names the selection as a breadcrumb whose parent crumb selects the parent, then moves the bar inside the selected block's own corner. It ends with a cold rerun of the photos usability task.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [block-toolbar-log.md](block-toolbar-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Breadcrumb name and a labelled parent button in the bar | – | done | `feat(web): name the selected block as a breadcrumb in the page editor's action bar` |
| 2 | Bar inside the selected block's corner | 1 | todo | |
| 3 | Usability rerun of task 3, and cleanup (research) | 1, 2 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The bar sits inside the selected block's top-right corner.** It never covers another block, only a corner of the selected one. A block too small to hold the bar keeps it above, as today.
- **The bar names the selection as a breadcrumb.** A block inside another reads "Parent › Child", for example "Photos › Photo 2". The parent crumb is a button that selects the parent, with the tooltip "Select the whole Photos block", and it replaces Puck's bare up-arrow. A top-level block shows only its own name.

### Defaults (not yet confirmed; change only if asked)

1. The parent crumb is the parent's canvas name (`canvasLabel`, e.g. "Section · Find us" or "Photos"). The child crumb is its own name without the "in …" suffix, and a photo in Photos is "Photo N", numbered like the panel's list (`photoSlots`).
2. The parent crumb truncates first when the bar runs out of room. The child crumb, the drag handle, Duplicate and Delete always stay.
3. A block is "too small" when the bar, at its final width, doesn't fit inside the block with an 8px inset on the top and right. A photo narrower than the bar therefore keeps it above.
4. The settings panel is unchanged: its heading stays the block's label (the e2e `editor.selected` reads it), and its "Select parent block" button stays.
5. The hover name tag (`BlockOverlay`) is unchanged.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **The bar is `BlockActionBar` in `BlockChrome.tsx`** (`chromeOverrides.actionBar`), no Puck patch. Its wrapper div carries `data-block-bar`, the e2e locator `editor.actionBar`, and the `1/zoom` counter-scale plus `useUnclippedShift`. The crumbs come from `breadcrumb()` in `block-actions.ts`. Puck's `parentAction` is no longer rendered.
- **How Puck 0.24.0 places the bar** (`node_modules/@puckeditor/core/dist/chunk-DQXMVPVM.mjs`, around lines 3480 and 3936–4060). The overlay's `actionsOverlay` is `position: sticky` with `top: 52/zoom`. Inside it, the `actions` div is absolute with `top: -44/zoom` and `right: 0`, so the bar sits above the block's top-right corner. On mount, `syncActionsPosition` sets that div's `top: 12px` if it starts above the viewport, and `left: 0` if it starts past the left edge. Puck's own `transform: scale(${1 / zoom}` lacks its closing paren and is ignored, which is why `BlockActionBar` counter-scales by `1/zoom` itself and moves down by `useUnclippedShift`.
- **Puck's `ActionBar` parts take few props.** `ActionBar.Action` spreads `aria-*` onto its `<button title={label}>`, but its types refuse `style`, and it overwrites `className`. `ActionBar.Group` and `ActionBar.Label` take no props. Layout therefore lives on our own elements, such as the wrapper's `*:min-w-0`.
- **Rich text is edited in the settings panel** (custom `richtext` field in `editor-fields.tsx`), not on the canvas, so a bar over the selected block never covers a caret.
- **The canvas is an iframe.** The bar renders in the iframe's document (`useUnclippedShift` uses `ownerDocument.defaultView`). The e2e helpers reach it through `editor.canvas`.
- **e2e:** `editor.selected` is the settings panel's `h2`. The drag-handle test (`editor.e2e.ts` › on Professional, "…a block moves by its handle") drags `[data-puck-drag-handle]` inside the bar. "Select parent block" is the panel's button, not the bar's. Bar tests live in the "action bar" describe, which has its own seed org, `bar`. `clickPage` is at module scope. Each seed org is a `pro-org` with a page cap, so a new describe that creates pages needs its own seed in `global-setup.ts` and `stack.ts`.
- **Where the bar sits today** (Phase 1 verify, desktop, zoom ≈0.48): for a photo in a Photos block just below a long "About us" paragraph, the bar fills the gap between the two Sections. It starts about 6 screen px under the paragraph's last line. Crumb truncation hasn't been seen in the running app.
- **`bun run verify` and `bun run test:editor` on this NixOS box** need a 64-bit `gcc-*-lib/lib` from `/nix/store` on `LD_LIBRARY_PATH` (sharp loads `libstdc++.so.6`), for the backend and for the spec's seeding. `/nix/store/1xw5xccqqh1xw3mvd70hyil6x418wxcm-gcc-14.3.0-lib/lib` works. The spec needs `bun run start:server` (:3001) and `bun run start:web` (:3000) already running.
- **Task 3 method (from #80 and #87).** A cold agent with the `e2e-test` skill gets owner wording and no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API with a scratch script. The page needs an "About us" Section with a paragraph long enough to reach the right edge just above the Photos section. Draw 2–3 photos in Chromium (landscape and portrait, one over 2 MB). Score ease 1–5 and record dead ends. A scratch script must send `origin: http://localhost:3000` with the session cookie, and a Button prop `style` is refused. The last two runs scored 4 and named the bar over the text and "Image"/"Photo" (since renamed) as friction.

---

## Phase 2: Bar inside the selected block's corner

**Goal:** a selected block's bar sits inside its own top-right corner and covers nothing outside the block. A block too small to hold it keeps it above.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`: the `BlockActionBar` wrapper div (`data-block-bar`, its `transform`, `transformOrigin` and `max-w-80`), `useUnclippedShift`, `useCanvasZoom`.
- `…/page-editor/use-block-actions.ts`: `scrollToBlock` already finds `[data-puck-component]` in the iframe's document, so reuse that lookup for the block's box.
- Puck reference only: `chunk-DQXMVPVM.mjs` lines in Standing notes.
- `Sinwy.WebFrontend/e2e/editor.e2e.ts`: put new tests in the "action bar" describe (seed `bar`), with `clickPage` and `twoSections` at module scope. `e2e/editor-fixtures.ts` already has `editor.actionBar`.

**Steps:**
- Move the bar from the override's wrapper (inside Puck's `actions` div). No CSS overrides of Puck's class names, and no patch. Measure the bar and the selected block (`[data-puck-component="<id>"]` in the iframe) in screen pixels after the `1/zoom` counter-scale.
- Inside means the bar's top is 8px below the block's top and its right edge 8px left of the block's right edge. Use the fit rule in Defaults 3. Measure again when the selection, zoom, block size or bar width changes. Puck's overlay already re-syncs on resize and scroll; reuse what fires.
- Keep the sticky behaviour: on a block taller than the viewport, scrolling down keeps the bar visible inside the block, and the bar never sits above the canvas's top edge. `useUnclippedShift` may become unneeded; remove it if so.
- The phone and tablet views (other zoom levels) must place the bar the same way.

**Tests that matter:**
- e2e: select the second Section of `twoSections`. The bar's box lies inside that Section's box and doesn't intersect the first Section's box.
- e2e: select a photo in `clickPage`. The bar lies inside the photo, or above it when the photo is narrower than the bar (assert whichever the fixture produces, and name which in the test).
- e2e: the handle drag test and the clicking tests still pass. A click on the bar's buttons never selects the block under it.

**Done when:**
- The bar never covers a neighbouring block in the desktop, tablet and phone views. `bun run verify` and `bun run test:editor` pass.

**Verify:** Use the same seed as Phase 1. In the editor at desktop width, click the Photos block, then each photo, then the "About us" Text. Take a screenshot each time: the bar sits inside the selected block's top-right corner, and the end of the "About us" paragraph is always readable. Switch to the phone view and repeat for one photo. Scroll a tall Section partly out of view while it is selected: the bar stays visible inside it. Drag a Section above the other by the bar's grip, then save: the DB's saved content has the new order. Nothing is simulated except login.

---

## Phase 3: Usability rerun of task 3, and cleanup (research)

**Goal:** a cold agent reruns task 3 and doesn't mention the toolbar hiding text or an unclear icon (the issue's Done when).

**Files:**
- Method: Standing notes, "Task 3 method". Check :3000 and :3001 before starting servers.
- Where findings land: `…/page-editor/BlockChrome.tsx`, `block-actions.ts`.

**Steps:**
- Run task 3 per the method with a cold agent. Record its path, its ease (1–5), and every moment it hesitated, guessed or clicked the wrong thing, especially around the bar, its crumbs and which thing is selected.
- Fix small findings here. Ask before filing larger ones as issues. Keep `bun run test:editor` green.
- Close out this plan's log, and comment on #98 with the result only with the user's approval.
- Final step: stop every dev server started during this plan's work unless the user asked to keep it running. Delete the scratch seed script, drawn photos, screenshots, browser logs and the seeded orgs.

**Tests that matter:**
- Any fix keeps `bun run test:editor` and `bun run verify` green.

**Done when:**
- The agent finishes the task without mentioning the bar covering text or an unclear icon, or the remaining gaps are filed as issues with the product owner's OK.

**Verify:** Seed `pro-org` with a published "Home" page without photos, per the method. The cold agent is told only: "Put two photos of the salon side by side. The photos are in <folder>." Afterwards the storefront shows two photos in one row on desktop, the published `page_content` holds two `/api/files/pages/<orgId>/` URLs, and `page_image` has matching rows. Nothing is simulated except login.
