# Photos add and remove plan

An owner who wants a third (or fourth) photo in a Photos block can add it from the Photos panel, and can remove one there too (issue #100). Today the panel lists "Photo 1" and "Photo 2" with Add/Change and nothing else, so the only way to grow the row is to drag an Image block into it, which the #87 usability rerun's cold agent never found. Done when a cold agent asked to "add a third photo next to the other two" does it without dragging blocks.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photos-add-remove-log.md](photos-add-remove-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Add and remove photos from the Photos panel | – | done | `feat(web): add and remove photos from the Photos panel in the page editor` |
| 2 | Usability rerun: add a third photo, and cleanup (research) | 1 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Up to 8 photos from the panel.** "Add another photo" shows while the block has fewer than 8 photos. The limit lives in the editor only: the schema doesn't change, stored pages with more stay valid, and dragging an Image in is not refused.
- **"Add another photo" adds a slot, then opens the file picker.** It appends an empty photo at the end of the row, selects it and opens the file picker, like an empty slot's "Add" today. If the owner cancels the picker, the empty slot stays and shows "Add a photo" on the canvas.
- **Remove goes down to one photo.** Each row has a Remove button while the block holds two or more photos. The last photo can't be removed from the panel; deleting the whole block is the way to drop it. Remove uses the normal "Deleted …" toast with Undo.
- **Panel only; no canvas affordance.** No "+" tile on the canvas. Selecting the Photos block shows the panel, as today.

### Defaults (not yet confirmed; change only if asked)

1. A new photo takes the shape every photo in the row already shares; if they differ, it is Square. The Image block's own default is Wide, so a plain `insert` is not enough.
2. Adding a photo is one undo step on its own, and the upload that follows is another (as for an empty slot's "Add" today).
3. Wording: the button under the list reads "Add another photo". At 8 it is replaced by muted text "A Photos block holds up to 8 photos." Each row's remove is an icon button named "Remove Photo N". The hint line above the list is unchanged. Rows renumber after a remove.
4. After a panel Remove the Photos block stays selected, so the owner can keep working in the list.
5. The block description "Two or more photos side by side." is unchanged.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **What Phase 1 built.** The Photos panel (`page-editor/PhotoSlots.tsx`) has "Add another photo" (hidden at `PANEL_PHOTO_LIMIT`, then the text "A Photos block holds up to 8 photos.") and a "Remove Photo N" icon button per row while 2+ photos remain. The actions are `blockActions.addPhoto` / `removePhoto` (`use-block-actions.ts`); the toast keeps a selected ancestor via `removeKeepsSelection` (`block-actions.ts`). Detail in the log's Phase 1 entry.
- **Known small gaps (candidates for Phase 2 fixes).** After a panel Remove, keyboard focus falls to `body`. The toast reads "Deleted Photo", not the row number.
- **Tests.** Unit: `org-dashboard/tests/page-editor-images.test.ts` (`newPhotoShape`), `page-editor-actions.test.ts` (`describe("panel photos")`). E2E: `Sinwy.WebFrontend/e2e/editor.e2e.ts`, `describe("empty slots")`, run with `bun run test:editor -- -g "empty slots"`. To select a Photos block on the canvas, click a photo, then "Select parent block"; clicking the block's corner lands on Photo 1.
- **NixOS library path.** The backend, `bun run verify` (server tests) and every `dev:*` seed script load `sharp`, which needs `libstdc++.so.6`: prefix them with `LD_LIBRARY_PATH="$NIX_LD_LIBRARY_PATH:$LD_LIBRARY_PATH"`.
- **Dev servers started by this plan.** Backend (`bun run start:server`, port 3001, log `.playwright-cli/server.log`) and frontend (`bun run start:web`, port 3000, log `.playwright-cli/web.log`), started in Phase 1 and left running. Stop them in Phase 2's final step. `server.log` barely logs requests, so it says little about uploads or saves.
- **playwright-cli and the file chooser.** While a file chooser is open, `playwright-cli` refuses every command except `upload`. Record any state you need inside the same `run-code` that clicks "Add another photo", then `upload`.
- **Usability task method (from #80 and #87).** A cold agent with the `e2e-test` skill, given the owner's wording and no UI hints. Seed a published "Home" page through the API with a scratch script; the script must send `origin: http://localhost:3000` with the session cookie, and a Button prop `style` is refused. A filled photo's `src` can be `/logo512.png`. Draw the photos in Chromium. Score ease 1–5 and record dead ends.

---

## Phase 2: Usability rerun: add a third photo, and cleanup (research)

**Goal:** confirm that a cold agent adds a third photo next to the other two without dragging blocks, fix anything small it trips on, and close the plan.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PhotoSlots.tsx`: the panel list, Add another photo and Remove, for any small fix (e.g. focus after Remove).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/use-block-actions.ts` (`addPhoto`, `removePhoto`) and `DeleteToast.tsx`, only if a fix touches the actions or the toast.
- Tests for any fix: `org-dashboard/tests/page-editor-actions.test.ts` (`panel photos`), `Sinwy.WebFrontend/e2e/editor.e2e.ts` (`empty slots`).
- `docs/photos-add-remove-plan.md`, `docs/photos-add-remove-log.md`.
- Scratch seed script and drawn photos in a temporary folder (deleted at the end).

**Steps:**
- Seed as in the usability task method: a published "Home" page whose Section holds a Photos block with two filled photos. Draw three photos in Chromium (landscape, portrait, one over 2 MB) into a scratch folder.
- Run two cold agents with the `e2e-test` skill and only this task: "Add a third photo next to the other two. The photo is in <folder>." Give no UI hints. Record each run's clicks, dead ends, any drag attempts and an ease score from 1 to 5.
- Fix small, clear issues in this phase's commit. Draft larger ones as follow-up issues and file them only with the user's OK.
- Mark the plan closed: Status table, a closing line with the follow-ups, and the log entry. Note on issue #100 only if the user asks.
- Final step: stop every dev server started during this plan's work unless the user asked to keep it running. Delete the scratch seed script, the drawn photos, screenshots, browser console logs and Playwright output this plan created.

**Tests that matter:**
- Any fix made here keeps Phase 1's unit and e2e tests passing, and gains a test if it changes behaviour.

**Done when:**
- Both runs add the third photo from the panel, with no drag and no guessing (ease 4 or better). If not, the gap is fixed here or filed with the user's OK.
- `bun run verify` exits 0 if code changed, and the temporary files are gone.

**Verify:** The rerun itself is the check: two cold-agent runs on the seeded published page, each ending with three photos in the Photos block in the draft and, if the agent publishes, on the live page. Simulated: nothing beyond the drawn photos.
