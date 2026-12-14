# Photo list plan

After adding a photo from the Photos panel, the owner can add the next one from the same place (issue #108, found in #98's task 3 rerun). Today **Add Photo 1** selects Photo 1, the panel switches to that photo's settings, and the "Photos in this block" list with **Add Photo 2** is gone. Done when a cold agent putting two photos side by side adds both from the same place.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photo-list-log.md](photo-list-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A photo's panel lists the photos in its row | – | done | `feat(web): keep the Photos list on a photo's panel in the page editor` |
| 2 | Usability rerun and cleanup (research) | 1 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **A photo's panel shows the row's list.** A photo inside a Photos block also shows the "Photos in this block" list, with its own row marked. Add and Change still select the photo, so upload progress, failure and Retry, the Shape notice and Description stay in the photo's own fields.

### Defaults (not yet confirmed; change only if asked)

1. The list sits where it does for the Photos block: between the toolbar and the fields (`RightPanel` in `EditorLayout.tsx`), so it is in the same place whichever is selected.
2. The selected photo's row has `aria-current="true"`, shows "Editing" as plain text instead of its Add / Change button, and keeps its Remove button.
3. A row whose photo is uploading shows "Uploading…" instead of "Empty", and a failed upload shows "Upload failed". It reads `uploads.view` for the slot's `${id}:src` key. Retry stays in the photo's own field.
4. Remove from the list with a photo selected: removing a different photo keeps the selected photo selected (found by id at its new index). Removing the selected photo selects its Photos block. Focus stays in the list, as it does today.
5. **Add another photo** keeps doing what it does today: it appends a slot, selects it and opens the file picker. The list stays visible because the new photo is in the row.
6. A photo outside a Photos block (a single Photo in a Section or Column) shows no list.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- With a photo in a Photos block selected, its row in the list says "Editing" (no Add/Change button, `aria-current="true"`); only the other rows say Change. Score runs against that, not "every row says Change".
- On this NixOS machine the backend, `bun run dev:*` and `bun run test:editor` need `LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` in the same command, or `sharp` fails to load (README, AI Agents).
- Phase 1 started the backend (`bun run start:server`, log `/tmp/photo-list/backend.log`) and web app (`bun run start:web`, log `/tmp/photo-list/web.log`); Phase 2's cleanup stops them and deletes `/tmp/photo-list/`.
- The Phase 1 verify run saw the first click on a canvas Heading right after the editor loaded not select it (the second did); likely the preview iframe taking focus, unchecked. If a cold agent trips on it, record it (log, Phase 1).

---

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
