# Photo shape plan

An owner knows when the page editor picks a photo's Shape for them, and can see what a Shape crops (issue #101, found in #87's task 3 reruns). Today an upload into a Photos row silently switches the whole row's Shape, and a Wide crop cuts off the top and bottom of a photo with no hint. Done when a cold agent uploading photos of different shapes doesn't report a surprise about Shape or cropping.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photo-shape-log.md](photo-shape-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A hand-picked Shape sets the whole Photos row | – | done | `feat(web): set a hand-picked Shape on every photo in a Photos row` |
| 2 | Say when an upload changes the Shape | 1 | done | `feat(web): say under Shape when an upload changes a photo's Shape` |
| 3 | Show what the Shape crops | 1 | done | `feat(web): dim what a photo's Shape crops in the settings preview and name it under Shape` |
| 4 | Usability rerun and cleanup (research) | 2, 3 | done | `docs: rerun the photo Shape usability task and close the photo shape plan` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The upload notice is a line under Shape.** It sits under the uploaded photo's Shape field and shows while that photo's photo and Shape are still what the upload left. Undo, a hand-picked Shape or another upload removes it. No toast, and nothing new is saved.
- **The crop shows as a frame and a hint.** The settings panel's photo preview shows the whole photo with the part the Shape hides dimmed. When a lot is hidden, a line under Shape says what and suggests Original.
- **A hand-picked Shape follows the row.** Picking a Shape on any photo in a Photos row sets it on every photo in that row, as one undo step, the same as an upload does. A line under Shape says the row shares it. Original for a row shows every photo whole, at its own height.

### Defaults (not yet confirmed; change only if asked)

1. An upload into a row whose photos all have Original keeps Original (Original never crops, so it always fits). Other rows keep today's `rowShape` rule: Wide while every filled photo is landscape, otherwise Square.
2. The upload notice shows only when the upload changed the Shape of at least one photo, and never for a Hero background. Wording: "Set to Wide for your landscape photo. The other photos in this row match." / "Set to Square so the photos in this row line up." (the row couldn't take the new photo's shape) / "Set to Wide for your landscape photo." (a Photo outside a row). Use "portrait" and "square" for the other cases.
3. The crop hint shows when the Shape hides 10% or more of the photo's width or height: "Wide hides the top and bottom of this photo. Choose Original to show all of it." ("the sides" for a crop across). The dimmed frame shows for any crop of 1% or more.
4. The frame isn't shown while an upload is in progress, since the preview is then the new photo but the Shape is still the old one.
5. At most one row line and one notice or hint under Shape at a time, in this order: the upload notice, then the crop hint, then the row line ("Every photo in this row uses this shape."). The phase that adds the last line checks the panel doesn't read as a wall of text.
6. Out of scope: moving the crop (focal point), changing `shapeFor`'s thresholds, a Shape control on the Photos block itself, and the Hero background image.

## Standing notes

The plan is closed: every phase is done. Follow-ups from Phase 4's rerun are #118 (a row Shape change re-crops untouched photos), #119 (the crop hint hidden behind the upload notice), #120 (Original rows at uneven heights), #121 (Pages list route to the editor) and #122 (storefront name spacing); see the log, Phase 4.
