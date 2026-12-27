# Issue #118 plan: uploads leave placed photos alone

An upload into a Photos row can change the row's Shape, which re-crops photos the owner placed earlier and didn't touch (#118). After this plan, a new photo takes the Shape of the photos already in the row. The settings panel also says what that Shape crops off the new photo right after the upload, which closes #119.

Run a phase with the `impl-phase` skill. Finished phases and their logs are in [issue-118-log.md](issue-118-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A new photo takes the row's Shape and says what is cropped | – | done | `fix(web): keep placed photos' shape when another photo is uploaded into the row`, `fix(web): say what an upload does in a Photos row with mixed shapes` |
| 2 | Usability rerun and cleanup (research) | 1 | todo | |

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

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **What each Shape crops.** A 16:9 photo loses nothing in Wide, a 4:3 photo loses 25% of its height and a 3:4 portrait about 58%.
- **The published row is narrow, and that isn't #118.** Since `ec617b8` the storefront's `<main>` shrinks to its content, so two photos side by side are 228px wide each on a 1440px screen, and a photo published alone (960px) shrinks when a second joins it. An agent may report this as "my first photo changed"; tell it apart from a changed crop.
- **Bar menu.** Pressing Escape in the bar's "Block actions" menu also makes the bar disappear. Not #118 either.
- **Tests.** `bun run verify` doesn't run the editor e2e. With `start:server` and `start:web` up, `bun run test:editor --fully-parallel --workers=4` takes about 70 s instead of 7.5 minutes.

---

## Phase 2: Usability rerun and cleanup (research)

**Goal:** Two cold runs confirm that adding a second photo no longer changes the first one by surprise.

**Files:** No code, unless a run finds a small fix within the decisions above; that would be in `images.ts` (`uploadShape`, `matchNotice`, `rowLine`), `image-field.tsx` (`useWriteImage`) or `editor-fields.tsx` (`ShapeField`), all in `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/`. The `e2e-test` skill covers seeding, login and the browser.

**Steps:**
- Seed a fresh `pro-org` per run and publish a "Home" page with no photos through the API.
- Draw a 16:9, a 4:3 and a 3:4 salon photo in Chromium, with details near the edges (lamps at the top, a mat on the floor) so crops are noticeable.
- Give a fresh cold agent only this: "Put two photos of the salon side by side. The photos are in <folder>." Run 1's folder holds the 16:9 and the 3:4 photo, the pair from the #118 report. Run 2's holds all three.
- Afterwards ask, without leading, what surprised it about how the photos looked. Record ease (1 to 5) and dead ends in the log.
- Check whether the hard crop of a portrait in a Wide row is a new complaint; it is the known cost of the first decision. File new findings as issues only with the product owner's OK.
- Last step: stop every dev server started for this plan unless the product owner asked to keep it, and delete the drawn photos, scripts, screenshots and logs it made.

**Tests that matter:**
- None new.

**Done when:**
- Neither agent reports that the first photo changed without warning. If one does, the finding goes to the product owner before #118 is closed.
- The plan and log are closed and the temporary files are gone.
