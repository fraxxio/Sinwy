# Photo list log

Finished phases of the [photo list plan](photo-list-plan.md).

## Phase 1: A photo's panel lists the photos in its row

**Goal:** With a photo in a Photos block selected, the panel shows the row's list with that photo marked, and the next empty slot's Add is one click away.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PhotoSlots.tsx`: `PhotoSlots`. The `photos` it lists comes from `selected?.type === "Photos"` today (line ~39). It also needs the parent Photos block when the selected item is an Image inside one.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/photo-row.ts`: `photosRowOf` finds a block's Photos row through `PuckApi`. `block-actions.ts` has `parentSelector` (~line 521), `selectorFor` (~390), `findBlock` (~47) and `zoneContent`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/images.ts`: `photoSlots`, `PhotoSlot`, `PANEL_PHOTO_LIMIT`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/uploads.ts`: `UploadView`, `isBusy`. `image-field.tsx` ~line 189 shows how a field subscribes (`useSyncExternalStore` on `uploads.subscribe` / `uploads.view`).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/use-block-actions.ts`: `removePhoto` (~229), `show` (~257), `selected` / `select` (~86 / ~97).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/DeleteToast.tsx`: `reportDelete`, and the `keepSelection` microtask in `DeleteToast` that clears the selection.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts`: `removeKeepsSelection` (~80).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/EditorLayout.tsx`: `RightPanel` (~237), where `PhotoSlots` is mounted. It should not need to change.
- Tests: `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts` ("panel photos" ~349, `removeKeepsSelection` ~421); `Sinwy.WebFrontend/e2e/editor.e2e.ts` `photos` → `empty slots` (~2051; tests at ~2079, ~2180 and ~2245 cover the list today).

**Steps:**
- Work out the listed Photos block from the selection: the Photos block itself, or the Photos parent of a selected Image. Pass the marked photo's id down. Keep this a plain function that can be tested without React, next to `photoSlots`.
- Mark the selected photo's row as in Default 2. Its Add / Change button goes away; Remove stays (and follows the existing "more than one photo" rule).
- Rows show the upload state as in Default 3. Subscribe once for the list rather than once per row if that stays simple.
- Selection after a list Remove, as in Default 4. Keep the rule in one plain function in `block-actions.ts` (a sibling or replacement of `removeKeepsSelection` that returns the selector to keep, or `null`), used by `reportDelete`. For "removing the selected photo selects its Photos block", the simplest route may be for `removePhoto` to select the parent before it dispatches the remove; then the existing "removed block was inside the selection" rule keeps it. Deletes from the canvas, Layers and keyboard keep their current behaviour unless the shared rule makes them better with no other change; say which in the log.
- The intro line "Click a photo on the page, or pick one below, to add or change it." stays for both selections.
- Keep the file input mounted across selection changes (standing note 1).

**Tests that matter:**
- Unit: the listed block and the marked id for a selected Photos block, a photo inside one, a photo in a Section (no list) and a non-photo block.
- Unit: the selection rule after a remove. Photo B selected, remove A → B still selected at its new index. B selected, remove B from the list → Photos selected. Photos selected, remove any → Photos stays. A top-level delete with nothing nested keeps today's result.
- e2e (rewrite ~2079): a new Photos block, **Add Photo 1**, pick a file. While it uploads, Photo 1's row says "Uploading…" and is marked. **Add Photo 2** is visible without **Select parent block**; pick a file. Photo 2's row is now marked, both rows end as "Change", and both canvas photos have stored `src`s.
- e2e: with Photo 2 selected, **Remove Photo 1** leaves Photo 2 (now "Photo 1") selected and focus in the list. Removing the selected photo selects Photos. Undo in the toast brings the photo back.
- e2e: an upload into Photo 1 that finishes after the selection moved to Photo 2 still lands in Photo 1, and the row's Shape follows both photos.

**Done when:**
- Both photos of a new Photos block can be added from the list without leaving it, and the list shows each photo's state while it uploads.
- `bun run verify` exits 0 and `bun run test:editor` passes.

**Verify:** Seed `pro-org` with a draft page holding a Section with a Heading. Open the editor, add a Photos block from the drawer next to the Heading, click **Add Photo 1** and pick a landscape JPEG. The panel shows Photo 1's settings, with a list above them where Photo 1 is marked and Photo 2 says Empty with **Add**. Click **Add Photo 2**, pick a second landscape JPEG. Photo 2 becomes the marked row; both rows say Change with thumbnails; the canvas shows both photos; the saved `page_content` has the Photos `items` with two stored `/api/files/pages/…` `src`s and Shape Wide. Then, with Photo 2 selected, **Remove Photo 1**: the toast offers Undo, Photo 2 stays selected and is now listed as Photo 1. Nothing simulated except login; uploads go through the real `page-images` route.

### Log (2026-12-14, `feat(web): keep the Photos list on a photo's panel in the page editor`)
- Shipped: `listedPhotos` (`block-actions.ts`) picks the Photos block to list from the selection: the Photos block itself or a selected photo's row, with that photo as `current`; `PhotoSlots` reads it from Puck's content and selector, so the list also shows for a selected photo. The current row has `aria-current="true"` and "Editing" in place of Add/Change, keeps Remove. Rows show "Uploading…" / "Upload failed" from one `useSyncExternalStore` subscription for the whole list (a joined string snapshot). `selectionAfterRemove` replaces `removeKeepsSelection`: it returns the selector to keep (unchanged when the removed block was inside the selection, shifted when a sibling photo in the same Photos row went) or `null`; `DeleteToast`'s microtask sets that selector. `removePhoto` selects the row before removing the selected photo. Unit tests for both helpers and `removePhoto`; e2e: the ~2079 test rewritten (both photos added from the list, first upload held until the second is picked, both land, Shape Wide), and a new "with a photo selected, removing…" test.
- Differs from plan: `listedPhotos` lives in `block-actions.ts`, not next to `photoSlots` in `images.ts`, since `block-actions.ts` already imports `images.ts` and the reverse would be a cycle. The sibling rule is limited to photos in the same Photos row: the existing e2e "the settings panel, the Layers row and the Delete key show the same toast" expects a Layers delete of another top-level block to clear the selection, so canvas, Layers and keyboard deletes elsewhere keep today's behaviour (a Layers delete of a sibling photo now keeps the selected photo too). "Both rows end as Change" reads as Change plus Editing for the selected row (Default 2). When a remove leaves only the selected photo, its row has no button, so focus goes to "Add another photo" to stay in the list. The two Remove e2e tests moved to a nested `removing` describe with a new `photoRemoves` seed org, because a Pro org holds only 5 pages and the new test made `photoSlots` need 6. A row whose photo is uploading shows Change (it only selects; a second pick would be ignored while busy).
- Checked in the running app: the full Verify brief passed in a subagent run (fresh `pro-org`, real `page-images` uploads): list above Photo 1's fields with Photo 1 marked and Photo 2 Empty/Add; after Add Photo 2 that row marked, Photo 1 Change, both thumbnails; saved Photos `items` with two stored `/api/files/pages/…` `src`s, `aspect` `wide`; Remove Photo 1 with Photo 2 selected showed "Deleted Photo 1" with Undo, kept the old Photo 2 selected and listed as Photo 1. No console errors, no server warnings. Undo after the list Remove wasn't pressed there (toast had closed); the e2e test covers it. Seen once: the first canvas click on a Heading right after load didn't select it; unchecked, likely iframe focus. `bun run verify` exit 0; `bun run test:editor` 50 passed.

## Phase 2: Usability rerun and cleanup (research)

**Goal:** Two cold runs add two side-by-side photos from the same place, or the remaining confusion is filed.

**Files:**
- None to change unless a run finds a small fix within the decisions above: `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PhotoSlots.tsx` (the list), `listedPhotos` / `selectionAfterRemove` in `block-actions.ts`.
- `docs/user-flow-map.md` §13 (~line 206): the Photos line says "each photo's panel: upload, description, Shape". Add that the panel lists the row's photos, with Add for each empty slot, for both the Photos block and each photo (the selected photo's row says Editing).
- This plan and its log.

**Steps:**
- Seed two fresh `pro-org`s through the API, one per run, each with a published "Home" page: a Section "Our salon" with a Heading "Our salon" and some text. Draw two landscape JPEGs in Chromium with big labels A and B and save them where the agent can pick them.
- Run twice, each with a fresh cold agent (general-purpose with the `e2e-test` skill), owner wording only: "On my Home page, add two photos side by side under 'Our salon' (use the files A and B), then publish." Score ease 1 to 5. Record where each photo was added from and any dead ends.
- Ask afterwards, without leading, whether anything about adding the photos was unclear.
- A finding outside the decisions becomes an issue or a comment on an open one, filed only with the product owner's OK.
- Last step: stop every dev server started for this plan unless the product owner asked to keep it, and delete the scratch scripts, drawn photos, screenshots, page snapshots, console logs and auth states the plan's work made.

**Tests that matter:**
- None new; `bun run verify` and `bun run test:editor` pass on the final tree.

**Done when:**
- In both runs both photos were added from the Photos list (or each run's other route is recorded and, if it was a dead end, filed).
- The plan and log are closed and the temporary files are gone.

**Verify:** The seed above; the cold agent gets only the task wording. Afterwards each org's published `page_content` has a Photos block under "Our salon" with two Images whose `src`s are stored `/api/files/pages/…` files, and the live page shows them side by side at Desktop width. Nothing simulated except login.

### Log (2026-12-14, `docs: rerun the photo list usability task and close the photo list plan`)
- Shipped: `docs/user-flow-map.md` §13 says the "Photos in this block" list is on the block's panel and on each photo's panel (Add for empty, Change for filled, Remove, "Add another photo"; the selected photo's row says Editing). No code changes.
- Run 1 (`seed-e19f362e`, ease 4): Pages → Home → Edit content. Unsure whether "Add puts a block at the end of the page" meant inside "Our salon", so selected the Section in Layers first; Ready-made Photos **+ Add** landed inside the Section. Photo A from the right panel's list (**Add** on Photo 1), B from the same list (**Add** on Photo 2), still shown on Photo 1's panel with Photo 1 "Editing". Published. Asked afterwards: adding the photos was clear; the unclear part was where the block would land. Also noted: the canvas slot hint "Click, then upload it on the right" reads like a two-step route next to the list's one-click Add; the bar's crumb truncates to "Pho… > Photo 2" over a half-width photo (#112, #113); nested buttons in Add cards (#110).
- Run 2 (`seed-5a2aadc0`, ease 5): same route, but read Layers' single "Section · Our salon" as meaning "end of the page" is inside that Section and clicked Add with nothing selected. The Photos block landed at the top level after the Section; the agent believed it was inside and only noticed the row "starts further left than the heading" on the live page. Both photos added from the list as in run 1. Asked afterwards: the panel title changing from "Photos" to "Photo" after A made it pause for a moment, but the list was right there. Also noted: "Saved" shows as soon as the editor opens (not filed).
- Filed with the product owner's OK: comment on #109 (Add with nothing selected lands after the last Section, and the owner can't tell it isn't inside).
- Differs from plan: none. The Phase 1 note about a first canvas click not selecting a Heading didn't come up (neither run clicked a canvas Heading).
- Checked in the running app: both orgs' published `page_content` has a Photos block with two Images whose `src`s are stored `/api/files/pages/…` files (`aspect` `wide`): inside the "Our salon" Section for run 1, after it at the top level for run 2. At 1440px both live pages show A and B side by side at the same y, loaded (run 1 x=233–1193, matching the heading; run 2 x=201–1225, as in #109). No console errors and no backend warnings in either run. `bun run verify` exit 0; `bun run test:editor` 50 passed. Dev servers stopped; `/tmp/photo-list/`, the page snapshots, console logs and the auth states made today are deleted.
