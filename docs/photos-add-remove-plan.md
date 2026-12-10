# Photos add and remove plan

An owner who wants a third (or fourth) photo in a Photos block can add it from the Photos panel, and can remove one there too (issue #100). Today the panel lists "Photo 1" and "Photo 2" with Add/Change and nothing else, so the only way to grow the row is to drag an Image block into it, which the #87 usability rerun's cold agent never found. Done when a cold agent asked to "add a third photo next to the other two" does it without dragging blocks.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photos-add-remove-log.md](photos-add-remove-log.md).

**Closed (2026-12-10).** Both cold runs added the third photo from the panel without dragging (ease 4 and 4). Follow-ups drafted in the Phase 2 log entry, not filed: a path from a single photo's panel to "Add another photo", the block bar's breadcrumb (truncated, covers the heading, inconsistent parent names), duplicated Add-panel card text for screen readers, and "Published" vs "Live".

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Add and remove photos from the Photos panel | – | done | `feat(web): add and remove photos from the Photos panel in the page editor` |
| 2 | Usability rerun: add a third photo, and cleanup (research) | 1 | done | `fix(web): number the removed photo in its toast and keep focus in the Photos panel after Remove` |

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

None; the plan is closed.
