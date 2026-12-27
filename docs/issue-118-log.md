# Issue #118 log

Finished phases of the [issue #118 plan](issue-118-plan.md).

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

### Log (2026-12-27, `fix(web): say what an upload does in a Photos row with mixed shapes`)
- Shipped: the upload change itself in `fix(web): keep placed photos' shape when another photo is uploaded into the row` (2026-12-25), then separate text for rows with mixed Shapes, with unit and e2e tests.
- Differs from plan: the mixed-row text was undecided; the product owner chose to reword both lines (now under Decisions). `rowLine` in `images.ts` picks the row line, and `uploadShape` returns `isMixed`.
- Also fixed, not caused by #118: the first full e2e run failed 17 of 52 tests. 16 of them had nothing to do with #118: most expected an older editor (photo numbers in the panel heading, the bar's "Block actions" menu, Add going into the last Section, the bar's place, the missing-description warning), and one had caught a real bug, the bar covering the bottom of a narrow photo in a side-by-side row (`BlockChrome.tsx`). The 17th, the #118 upload test, stopped on the old panel heading. A booking email test also failed on Bun 1.4.5, whose ICU writes "Sunday, 1 March"; CI has 1.3.13, so the test takes both.
- Checked in the running app: `verify` exit 0; `test:editor` exit 0, 53 passed. Replacing photo 2 of a 16:9 pair with a 3:4 portrait left photo 1 the same on the canvas and pixel-identical on the published page, and the panel showed the notice, the crop sentence and the row line. Not checked: a phone-width published page.
- Found, not fixed: the storefront's `<main>` shrinks to its content since `ec617b8`, and Escape in the bar's menu makes the bar disappear.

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

### Log (2026-12-27, `docs: record the issue #118 usability rerun and close the plan`)
- Shipped: no code. Two cold runs, each on a fresh `pro-org` with a published "Home" page. Both agents put two photos side by side and published them.
- Result for #118: in both runs the second upload left the first photo as it was (16:9 chairs, then the 3:4 reception photo; 24 of 38,690 canvas pixels differ, next to a changed selection outline). Neither agent said an upload changed the first photo.
- Ease: 3 of 5 in both runs. Adding and publishing alone would have been a 5; the points went on getting a wide and an upright photo to look right together.
- Run 1 (16:9 and 3:4): chairs, then reception, which Wide cropped. Chose Original, saw the chairs photo cut on the canvas, tried Height (no effect) and Square, went back to Original and published expecting a sliced chair. The published page showed both photos whole.
- Run 2 (all three): the same up to Original and Height, then replaced the reception photo with the 4:3 washbasins and published that pair in Original.
- Hard crop of a portrait in a Wide row: both agents were surprised by it, but the dimmed preview and the crop sentence told them what was hidden and what to do. Both had to scroll to find the sentence.
- New finding, not fixed: an Original row is cropped on the canvas and not on the published page. Measured with Height at Regular: the row is 512px tall on the canvas (1280px viewport) and 256px published at 1280, 1440 and 1920px. Fixed in phase 3.
- Smaller remarks: "Change" next to a photo in the list only opens its settings, while "Add" opens the file window (run 2); replacing a photo keeps the old description without a reminder (run 2); the first click on photo 2 after typing a description didn't select it (run 1, not reproduced); "Select parent block" meant nothing to the run 1 agent; an Original pair leaves empty space on the right of the published page (both).
- Differs from plan: the agents also got the page's address, a logged-in browser and rules for driving it, because the task sentence alone gives them no way in. The question about surprises asked them to compare the published page with the photo files.
- Not checked: `bun run verify` wasn't run, because only docs changed; a published page at phone width; Original on the canvas in Tablet view.
- Environment: on this NixOS machine the backend needed `LD_LIBRARY_PATH=/run/current-system/sw/share/nix-ld/lib` to load `sharp` from an agent's shell.

## Phase 3: An Original row shows every photo whole

**Goal:** Choosing Original shows every photo in the row whole and equally tall, the same in the editor and on the published page, and Height works in both.

**Files:**
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `PHOTO_ROW_FLEX`, `PHOTO_HEIGHTS`, the `Image` and `Photos` renderers
- `Sinwy.WebFrontend/src/shared/tests/page-document-view.test.ts`, `Sinwy.WebFrontend/e2e/editor.e2e.ts`
- `docs/user-flow-map.md` §13

**Done when:**
- Rows of two to four photos, at every Height, show each photo whole and equally tall on desktop, tablet and phone, in the editor and on the published page, and nothing runs off the page.
- `bun run verify` and `bun run test:editor` pass.

### Log (2026-12-27, `fix(web): show every photo in an Original row whole, in the editor and on the live page`)
- Cause in the editor: Puck's `._DropZone { height: 100% }` is outside any CSS layer, so it beat the row's `h-48`/`h-64`/`h-80` class. A row with an upright photo lost 31 to 36% of each photo, and Height did nothing. From `6d0611e` (#120), which was never checked in a browser.
- Also wrong on the published page: photos in a full row didn't shrink. Two 16:9 photos at Tall needed 1154px in a 960px row, and four at Regular 1868px. On a phone set to Side by side they were cropped by up to 51% and ran off the screen.
- Shipped: the row passes its height as `--photo-height`. Each photo gets a hidden copy at that height, which gives its div the right width without knowing the photo's ratio, so flexbox shrinks all the photos by the same factor. The copy has the same `src` and `srcset`, an empty `alt` and `aria-hidden`.
- Checked in the running app: 9 rows (2 to 4 photos, all Heights) × both phone layouts × desktop, tablet and phone, in the editor and published. All whole, side-by-side photos equally tall to within 1px, none running off the page. Empty slots line up too. The new e2e test fails on the old code.
- Tests: `verify` exit 0. `test:editor` passed 54 of 55 while `verify` ran beside it; the other test lost its connection (`ECONNRESET`) on an API call and then passed 4 of 4 repeats.
- Not checked: browsers other than Chromium.
- Found, not fixed: a Photos block saved before Height existed shows no Height option selected, though it renders at Regular.
- For tests: an Original photo is two `<img>` elements, so locate it with `img:visible`.
