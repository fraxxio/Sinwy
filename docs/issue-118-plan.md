# Issue #118 plan: uploads leave placed photos alone

An upload into a Photos row can change the row's Shape, which re-crops photos the owner placed earlier and didn't touch (#118). After this plan, a new photo takes the Shape of the photos already in the row. The settings panel also says what that Shape crops off the new photo right after the upload, which closes #119.

Run a phase with the `impl-phase` skill. Finished phases and their logs are in [issue-118-log.md](issue-118-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A new photo takes the row's Shape and says what is cropped | – | todo (code written, checks left) | |
| 2 | Usability rerun and cleanup (research) | 1 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Placed photos never change on an upload.** When the row already holds another photo, the uploaded one takes the row's Shape, even if that crops it hard. No other photo's Shape changes.
- **The first photo still sets the row's Shape.** With no other photo in the row, an upload works as today, and the empty slots follow it.
- **#119 is part of this plan.** After an upload, the panel shows both the upload notice and the crop sentence, instead of the notice hiding the sentence.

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

- **Upload path.** `useWriteImage` (`image-field.tsx`) is the only writer, used by the photo's panel and by the Photos list (`PhotoSlots.tsx`). It reads the row when the upload finishes, so with two uploads running, the first to finish sets the Shape and the second must match it.
- **Two shape values.** Each Image has `aspect`. The Photos block also has a hidden `rowShape` prop (since #120), and only its `auto` value matters: it switches the row to the one-height Original layout. `ShapeField.choose` writes both; uploads write only `aspect`. Rows set to Original before #120 have `aspect` `auto` but `rowShape` `square`, so writing `rowShape` into a row with placed photos would change how they look.
- **`shapeFor`.** Wide from ratio 1.3, Original under 0.8, else Square. A 4:3 photo in Wide loses 25% of its height; a 3:4 portrait in Wide loses about 58%.
- **Notices.** `shape-notices.ts` keeps one per photo, shown while its `src` and `aspect` are what the upload left, so it comes back on Redo.
- **Tests.** `bun run verify` doesn't run the editor e2e. Run `bun run test:editor` with `start:server` and `start:web` up. Puck merges edits less than 250 ms apart into one undo step.
- **Phase 1 progress (2026-12-25).** All its steps are written and committed. Left: everything under its **Done when**. The updated e2e tests have never been run.
- **Mixed rows.** When placed photos have different Shapes, the new photo becomes Square, but the panel still says "to match this row" and "Every photo in this row uses this shape." Both are wrong there; the wording is not decided.

---

## Phase 1: A new photo takes the row's Shape and says what is cropped

**Goal:** Uploading into a row that already holds a photo changes only the uploaded photo, and the panel says what its Shape hides.

**Files** (editor files are in `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/`):
- `images.ts`: `rowShape`, `newPhotoShape`, `uploadNotice`, `cropHint`, `photoSlots`
- `image-field.tsx`: `useWriteImage`
- `editor-fields.tsx`: `ShapeField` (the `lines` array)
- `photo-row.ts`: `photosRowOf`, whose `replace` already accepts `rowShape`
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-images.test.ts`: `rowShape`, `uploadNotice`
- `Sinwy.WebFrontend/e2e/editor.e2e.ts`: "a photo from the device fills an Image…" (~line 1638), "a Shape picked on one photo…" (~1745), "the photo preview dims…" (~1963)
- `docs/user-flow-map.md` §13, the "upload →" lines

**Steps:**
- Split the row branch of `useWriteImage` on whether another photo is placed (Default 1).
- With one placed: only the uploaded photo's `src` and `aspect` change. Its Shape comes from the placed photos through `newPhotoShape`. Don't write the block's `rowShape`, and clear only this photo's notice.
- With none placed: keep today's Shape rules, set every slot, and also write the block's `rowShape` so a leftover `auto` can't disagree with the photos.
- Simplify `rowShape` to the first-upload case, since its checks on other placed photos no longer apply. Update its comment and the one on `useWriteImage`.
- Add the "to match this row" notice (Default 5). Keep the existing wording for a first upload and for a Photo outside a row.
- In `ShapeField`, show the notice and the crop sentence together (Default 6).
- Each upload stays one undo step.
- Update `docs/user-flow-map.md`: the first photo sets the row's Shape, later ones take it, and the panel says what is cropped.

**Tests that matter:**
- Unit: portrait into a Wide row gives Wide; landscape into a Square row gives Square; anything into an Original row stays Original; placed photos with mixed Shapes give Square; an unsafe `src` doesn't count as placed; the first-upload rules are unchanged.
- e2e: a 16:9 photo, then a 3:4 portrait in slot 2. Photo 1 stays Wide on the canvas and in the saved page. Photo 2 shows the match notice and "Wide hides the top and bottom of this photo…". One Undo takes back only photo 2.
- e2e: update the `crop` test, which now asserts that the crop sentence is hidden while the notice shows. It must be visible for the 1200×900 upload.

**Done when:**
- `bun run verify` and `bun run test:editor` both exit 0.
- In the running app, a second photo of another shape leaves the first one identical on the canvas and on the published page.

---

## Phase 2: Usability rerun and cleanup (research)

**Goal:** Two cold runs confirm that adding a second photo no longer changes the first one by surprise.

**Files:** No code, unless a run finds a small fix within the decisions above. The `e2e-test` skill covers seeding, login and the browser.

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
