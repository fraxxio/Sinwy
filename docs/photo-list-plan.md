# Photo list plan

After adding a photo from the Photos panel, the owner can add the next one from the same place (issue #108, found in #98's task 3 rerun). Today **Add Photo 1** selects Photo 1, the panel switches to that photo's settings, and the "Photos in this block" list with **Add Photo 2** is gone. Done when a cold agent putting two photos side by side adds both from the same place.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photo-list-log.md](photo-list-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A photo's panel lists the photos in its row | – | done | `feat(web): keep the Photos list on a photo's panel in the page editor` |
| 2 | Usability rerun and cleanup (research) | 1 | done | `docs: rerun the photo list usability task and close the photo list plan` |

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

The plan is closed: every phase is done. Both cold runs added both photos from the Photos list. Follow-up from Phase 2's rerun: a comment on #109 (Add with nothing selected lands after the last Section, and the owner can't tell it isn't inside); see the log, Phase 2.
