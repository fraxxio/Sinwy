# Issue #118 plan: uploads leave placed photos alone

An upload into a Photos row can change the row's Shape, which re-crops photos the owner placed earlier and didn't touch (#118). After this plan, a new photo takes the Shape of the photos already in the row. The settings panel also says what that Shape crops off the new photo right after the upload, which closes #119.

Every phase is done; their logs are in [issue-118-log.md](issue-118-log.md). Before #118 is closed, the product owner decides on the Original finding below.

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A new photo takes the row's Shape and says what is cropped | – | done | `fix(web): keep placed photos' shape when another photo is uploaded into the row`, `fix(web): say what an upload does in a Photos row with mixed shapes` |
| 2 | Usability rerun and cleanup (research) | 1 | done | `docs: record the issue #118 usability rerun and close the plan` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Placed photos never change on an upload.** When the row already holds another photo, the uploaded one takes the row's Shape, even if that crops it hard. No other photo's Shape changes.
- **The first photo still sets the row's Shape.** With no other photo in the row, an upload works as today, and the empty slots follow it.
- **#119 is part of this plan.** After an upload, the panel shows both the upload notice and the crop sentence, instead of the notice hiding the sentence.
- **Rows with mixed Shapes get their own text.** The upload notice is "Set to Square because the photos in this row have different shapes." and the row line is "Choosing a shape sets it on every photo in this row."

### Defaults (not yet confirmed; change only if asked)

1. "Placed" means the canvas shows a photo in the slot, the same test as `photoSlots`. An empty slot or an unsafe address doesn't count.
2. If the other placed photos have different Shapes (possible after dragging one in), the new photo becomes Square and the others keep theirs. This is what `newPhotoShape` already does for an added slot.
3. Replacing the only photo in a row counts as a first upload, so the row may change Shape. Replacing one of several takes the others' Shape.
4. A first portrait still makes the row Square, and a row set to Original still stays Original, as today.
5. New notice: "Set to Wide to match this row." (with the row's Shape name). It shows when the upload changed the photo's own Shape, or when `shapeFor` would have picked a different one.
6. Line order under Shape: upload notice, crop sentence, "Every photo in this row uses this shape."
7. The dimmed crop preview and its 10% threshold for the sentence stay as they are.

## Open finding

**An Original row is cropped in the editor but not on the published page.** Both usability runs hit it after following the panel's advice to choose Original: the first photo lost its sides on the canvas with no warning. Uploads don't cause it. Puck's `._DropZone { height: 100% }` is outside any CSS layer, so it beats the `h-48`/`h-64`/`h-80` class that `Photos` in `blocks.tsx` puts on the row, and Height does nothing on the canvas either. Dates from `6d0611e`. Not fixed and not filed.
