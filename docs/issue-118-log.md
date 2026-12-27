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
