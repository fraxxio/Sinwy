# Block toolbar log

Finished phases of the [block toolbar plan](block-toolbar-plan.md), each with its spec and log entry.


---

## Phase 1: Breadcrumb name and a labelled parent button in the bar

**Goal:** the bar reads "Photos › Photo 2" for a selected photo and "Photos" for a top-level Photos block. Clicking the "Photos" crumb selects the whole block. The bare up-arrow is gone.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`: `BlockActionBar`, `chromeOverrides.actionBar`, `useCanvasLabel`.
- `…/page-editor/block-actions.ts`: `canvasLabel`, `labelWithin`, `labelOf`, `findWithParent`, `blockTitle`. Add the pure breadcrumb helper here.
- `…/page-editor/images.ts`: `photoSlots` (numbering).
- `…/page-editor/use-block-actions.ts`: `selectParent` (~line 173).
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts` (unit tests for `block-actions.ts`).
- `Sinwy.WebFrontend/e2e/editor.e2e.ts` › clicking (`clickPage` already has a titled Section with a Photo, and a Photos block in a Section).

**Steps:**
- Add a pure helper in `block-actions.ts` that returns, for a block id, `{ parent: string | null, own: string }` per Defaults 1. The parent is `null` at the root. Keep `canvasLabel` as it is, because Layers, toasts and the hover tag use it.
- In `BlockActionBar`, drop Puck's `parentAction` and `ActionBar.Label`. Render the parent crumb as an `ActionBar.Action` with `aria-label` and `title` "Select the whole <parent> block", then a "›" separator, then the own crumb as a label. A top-level block shows only the own crumb.
- The parent crumb shows text, not an icon, and truncates with an ellipsis (Defaults 2). Give the bar a max width so a long section title can't stretch it.
- Clicking the crumb must select only: no history entry, no save.

**Tests that matter:**
- Unit: the helper for a root block, a Heading in a titled Section, a photo in Photos ("Photo 2"), Photos in a titled Section, and an id that isn't found.
- e2e (clicking): select `gallery-2`, and the bar reads "Photos › Photo 2". The crumb button named "Select the whole Photos block" selects Photos (panel `h2` "Photos"), and Undo stays disabled. Select `intro-title`, and the bar shows no parent crumb.
- The handle drag test still passes.

**Done when:**
- The bar shows the breadcrumb and the parent crumb selects the parent. `bun run verify` and `bun run test:editor` pass.

**Verify:** Seed a `pro-org` owner with a page (scratch script through the API) that has a Section titled "About us" with a long Text paragraph, then a Section with a Photos block of two photos, one filled and one empty. Log in, open the page in the editor, and click the second photo. The bar reads "Photos › Photo 2", with no bare arrow. Hover "Photos": the tooltip reads "Select the whole Photos block". Click it: the panel heading is "Photos", and the bar reads "Section › Photos" or the Section's titled name. Undo stays disabled, and the page's latest version in the DB is unchanged. Nothing is simulated except login.

### Log (2026-12-08, `feat(web): name the selected block as a breadcrumb in the page editor's action bar`)
- Shipped:
  - `breadcrumb(content, id)` in `block-actions.ts` returns `{ parent, own }`. The parent is the parent's `canvasLabel`. The own name is `labelWithin(block, null)`, and a photo in Photos is "Photo N" from `photoSlots`.
  - `BlockActionBar` renders the drag handle, then the parent crumb as an `ActionBar.Action` with title and aria-label "Select the whole <parent> block", which calls `selectParent`. After it come "›", the own crumb, Duplicate and Delete.
  - Within the wrapper's `max-w-80`, the parent crumb truncates first. The own crumb is `shrink-0`, capped at `max-w-48`.
  - Unit tests are in `describe("breadcrumb")`. A new e2e test is in the "action bar" describe.
- Differs from plan:
  - The e2e step "select `intro-title`, no parent crumb" was wrong, because `intro-title` is a Heading inside the "Welcome in" Section. The test asserts "Section · Welcome in › Heading" for it, and "Section · Welcome in" with no crumb button for the top-level `intro` Section.
  - The refused-drop toast said "click ⮤ in the bar above the Heading". It now names the crumb: "click “Section · Find us” in the Heading's bar".
  - The new test got its own seed org, `bar`, because a sixth page went over the `clicks` org's page cap.
  - Per Defaults 1, a parent inside a titled Section is named with the suffix. For example, a photo's crumb reads "Photos in Our salon", and the tooltip reads "Select the whole Section · About us block". This wording is awkward, but it was left for the product owner to decide.
- Checked in the running app (subagent, seeded `pro-org` page with "About us" text and Photos):
  - Photo 2 selected shows "Photos › Photo 2", with no up-arrow, and the tooltip attribute is "Select the whole Photos block".
  - Clicking the crumb selects Photos, and the bar then reads "Section › Photos". Undo stays disabled, and `page_content` stays at version 2 with the same md5.
  - The About text shows "Section · About us › Text".
  - There were no console or log errors.
  - Not checked: the native tooltip drawn on screen (headless), and crumb truncation (no name was long enough).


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

### Log (2026-12-08, `feat(web): place the page editor's block bar inside the selected block's corner`)
- Shipped:
  - `useCornerPlacement` in `BlockChrome.tsx` replaces `useUnclippedShift`. The bar wrapper is now `absolute top-0 right-0 w-max max-w-80 origin-top-right` inside Puck's `actions` div, so that div no longer takes the bar's width. On every render, scroll (capture, in the iframe) and resize of the bar or the block, the hook measures the selected block and the bar. It sets `translate(x, y) scale(1/zoom)` imperatively, relative to the bar's natural spot.
  - Inside: the bar's top is at `max(block top, canvas top) + 8`, clamped to the block's bottom. Its right edge is 8 px in from the block's right edge.
  - Too small (Defaults 3): the bar's bottom sits 8 px above the block, never above the canvas top, and its right edge is still 8 px in.
  - `BlockOverlay` now always renders its root, marked `data-block-overlay`, plus `data-selected-block=<id>` when selected. A bar whose overlay is drawn but not selected renders empty and without `data-block-bar`. While no overlay is drawn (during a handle drag), the bar keeps its last state, so the handle stays mounted.
  - e2e, "action bar" describe:
    - The Section's bar is in its corner on Desktop, Tablet and Phone, and it doesn't touch the Section above.
    - A Photos photo (269px wide) holds the bar inside. A click on the crumb selects Photos and doesn't select the photo under the bar. From Photos, the bar lies over Photo 2, and its crumb selects the Section.
    - In a 4-photo row, each photo is narrower than the bar, so the bar sits above.
- Differs from plan:
  - The plan's fixture photo (`clickPage`'s `gallery-1`) holds the bar inside. The "above" case got its own fixture: a Welcome Section, then four photos. Without the Section first, the photo sat at the canvas top and the clamp pushed the bar onto it.
  - Puck's zoom is 1 here, because our canvas scales the iframe itself. So Puck's natural "above" spot is only 44 iframe px above the block, and the bar's height made it overlap. The "above" spot is therefore computed too, not left to Puck.
  - Puck draws a bar in every hovered block's overlay, which led to two `[data-block-bar]` matches, two drag handles and two copies in the accessibility tree. This is fixed by the selected-overlay marker above.
  - Puck's `actions` div still has a 16×36 iframe-px invisible hit box above the corner. It was left alone, because there are no CSS overrides of Puck class names.
- Checked in the running app (subagent; seeded `pro-org` page with "About us", Photos and a tall Section; desktop zoom 0.6):
  - Photo 1, Photo 2, the Photos block and the Photos Section all have the bar inside, with an 8/8 inset and no overlap with other Sections or the "About us" text.
  - The "About us" Text (31px tall) puts the bar above it, in the Section's padding beside the heading. Its paragraph stays fully readable.
  - Phone view, Photo 1: inside, 8/8.
  - A tall Section scrolled 400px and fully: the bar stays 8 px below the canvas top, inside the Section.
  - A drag by the grip moved the Photos Section first, and the saved `page_content` v4 has the new order.
  - No console or server log errors.
  - Not checked: a tall Section with only its bottom in view (the page's scroll range didn't reach it), crumb truncation, and the Tablet view by hand (covered by e2e).

## Phase 3: Usability rerun of task 3, and cleanup (research)

**Goal:** a cold agent reruns task 3 and doesn't mention the toolbar hiding text or an unclear icon (the issue's Done when).

**Files:**
- Method: Standing notes, "Task 3 method". The dev servers on :3000 and :3001 were already running before Phase 2, and they log to `/tmp/sinwy-web.log` and `/tmp/sinwy-server.log`. Ask the user before stopping them in the final step.
- Where findings land: `…/page-editor/BlockChrome.tsx` (`BlockActionBar`, `useCornerPlacement`, `BlockOverlay`), `block-actions.ts` (`breadcrumb`, `canvasLabel`). Its e2e tests are in `e2e/editor.e2e.ts`, in the "action bar" describe (seed `bar`).
- Left from Phase 2's verify, to delete in cleanup: seeded org `ed13ac67-a764-462d-88c0-a49e3d2c6944` (slug `seed-326624e8`) and its page `ad8910e8-b853-4742-9d57-64cc5dce6f0c`, `/tmp/bar-verify/`, and `.playwright-cli/auth/bCTSXFAcwVeZ3EjoeuE0RvS5bUDBIflK.json`.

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

### Log (2026-12-09, `feat(web): label the page editor block bar's Duplicate and Delete where they fit`)
- Run 1 (bar as shipped in Phase 2): ease 4. The agent added Photos from the Add panel, uploaded Photo 1 through the panel's Add and Photo 2 from the canvas slot, then published. It didn't mention the bar covering text, and it told a photo from the group by the breadcrumb. It called the bar's Duplicate/Delete icons unlabelled (they only had tooltips), which fails Done when.
- Shipped (product owner's choice, asked twice): Duplicate and Delete show text labels when the labelled bar fits inside the block. Otherwise `useCornerPlacement` sets `data-compact`, which collapses the labels to `sr-only` (icons + tooltips) and caps the bar's width at the block's room, so the parent crumb truncates (down to 48px, about "Pho…"). Only then does the bar go above, always compact. At 1440 wide the labelled bar is 328px and a half-width photo has 280px of room, so a photo in a two-photo row gets icons only.
- Differs from plan: the bar's `max-w-80` became a 384px cap set in `place()`. A labelled bar above a one-line Text covered the Text above it and broke two "rich text" e2e clicks, hence "always compact when above". The crumbs got `data-block-crumbs` and the e2e fixture `editor.breadcrumb`, because the bar's own text now includes the labels.
- Run 2 (labelled bar, fresh org): ease 4, task done, and it also set "On a phone" to Side by side. No text was covered, and the breadcrumb helped again. It still found the icon-only bar on a half-width photo unclear ("does trash delete the image or the slot?"). It also reported that a selected Photos block's bar sits on Photo 2 so Photo 2 looks selected, and that in Phone preview the bar covers most of the ~80px-tall photos. With the product owner's OK these were filed as #112, #113 and #114, which settles Done when.
- Other findings, reproduced and filed with OK: #108 (after an upload from the Photos panel, the next slot's Add is gone; both runs), #109 (a top-level Photos row spans 201–1225 against the Section text's 233–1193), #110 (two "Add Photos" buttons in the accessibility tree, nameless canvas wrappers for Photos/photos), #111 (no prompt for photo descriptions, so `alt=""` is published). Not filed (product owner's call): the hover name tag over the heading under the cursor, the Publish toast over the panel's Move buttons, the Add panel's hint wording, and "On a phone" defaulting to Stacked.
- Checked in the running app: run 1's published `page_content` held two `/api/files/pages/<orgId>/` URLs matching its two `page_image` rows. The live page had both photos on one row (y=718) at 1440. Labelled bar inside a Section (desktop), compact bar inside a half-width photo with the whole "Photos › Photo 2" crumb, and compact inside a Section in Phone view. No console errors, and the server and web logs were clean. `bun run test:editor` 39/39, `bun run verify` exit 0. Not checked by hand: Tablet view (e2e covers it).
- Cleanup: a comment on #98 gives the result and links the follow-ups. Seeded orgs `ed13ac67…`, `e49b6fbe…` and `a4062fa8…` were deleted through Better Auth's `organization/delete` (0 rows and 0 `page_image` rows left). Scratch scripts, photos, screenshots, session files and browser logs were removed. Both dev servers were stopped.
