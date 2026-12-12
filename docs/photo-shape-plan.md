# Photo shape plan

An owner knows when the page editor picks a photo's Shape for them, and can see what a Shape crops (issue #101, found in #87's task 3 reruns). Today an upload into a Photos row silently switches the whole row's Shape, and a Wide crop cuts off the top and bottom of a photo with no hint. Done when a cold agent uploading photos of different shapes doesn't report a surprise about Shape or cropping.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [photo-shape-log.md](photo-shape-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | A hand-picked Shape sets the whole Photos row | – | done | `feat(web): set a hand-picked Shape on every photo in a Photos row` |
| 2 | Say when an upload changes the Shape | 1 | done | `feat(web): say under Shape when an upload changes a photo's Shape` |
| 3 | Show what the Shape crops | 1 | done | `feat(web): dim what a photo's Shape crops in the settings preview and name it under Shape` |
| 4 | Usability rerun and cleanup (research) | 2, 3 | todo | |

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

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Shape.** Image's `aspect` select "Shape": `auto` Original, `square` Square, `wide` Wide (16:9, `SHAPE_RATIOS` next to `ASPECTS` in `blocks.tsx`); the render is `object-cover`, centred, the same on canvas and storefront. `shapeFor` (`page-editor/images.ts`) gives Wide from ratio 1.3, Original under 0.8, else Square, so a 4:3 photo goes Wide and loses a quarter of its height. In a Photos row every photo shares one Shape (upload: `rowShape`; hand-pick: `ShapeField.choose`), as one undo step.
- **Under Shape.** `ShapeField` (`editor-fields.tsx`) shows `[upload notice || crop hint, row line]`. The notice (`shape-notices.ts`) shows while the photo's `src` and `aspect` are what the upload left. The hint and the preview's dimmed frame (`PhotoPreview` in `image-field.tsx`, `data-crop`) come from `cropOf` with the natural size in `photo-sizes.ts`, written by the preview's load. During an upload the frame hides but the hint still describes the photo on the page (log, Phase 3).
- **Tests.** Unit: `src/modules/org-dashboard/tests/page-editor-images.test.ts`. e2e: the `photos` describe in `e2e/editor.e2e.ts` (upload, row Shape, `crop`, `empty slots`); each nested describe has its own seeded org (`e2e/global-setup.ts`, `e2e/stack.ts`) because a Pro org holds 5 pages. `bun run verify` doesn't run them: `bun run test:editor` (47 tests, ~3 min) with `bun run start:server` (:3001) and `bun run start:web` (:3000) up. Puck merges edits less than 250 ms apart into one undo step.
- **Running app** (from the #87 plan). NixOS: `export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` before `start:server`, `test:editor` and `dev:*`, or `sharp` fails to load. The first `test:editor` after a cold backend start can time out in global setup's seed; rerun. Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `bun run dev:login-as`. Image blocks can't be top-level; seed them inside a Section or Photos. Saved content is in `page_content`, uploads in `page_image`. To add a Photo outside a row, select the Section before Add (with Photos selected, Add appends to the row); the drawer has two "Add Photo" buttons and scripts must click `.last()`. A scratch Playwright script must launch with `executablePath` from `.playwright/cli.config.json`, and a scratch API script must send `origin: http://localhost:3000` with the session cookie. Phase 3 left `start:server` and `start:web` running (logs `/tmp/sinwy-server.log`, `/tmp/sinwy-web.log`) if the session is still up; Phase 4's last step stops them.
- **Task 3 method** (from #80 and #87). Cold agent with the `e2e-test` skill, owner wording, no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API; draw the photos in Chromium. Score ease 1 to 5 and record dead ends. #87's two runs both scored 4; both reported Shape switching to Wide on its own.

---

## Phase 4: Usability rerun and cleanup (research)

**Goal:** Two cold task 3 runs with photos of different shapes report no surprise about Shape or cropping, or the remaining surprises are filed.

**Files:** None to change unless a run finds a small fix within the decisions above; the Shape code is `page-editor/images.ts` (`cropOf`, `cropHint`, `uploadNotice`), `editor-fields.tsx` (`ShapeField`) and `image-field.tsx` (`PhotoPreview`, `useWriteImage`). This plan and its log, `docs/user-flow-map.md` (check whether it now covers the editor).

**Steps:**
- Run the task 3 method from the standing notes twice, each with a fresh cold agent. Draw a 4:3 landscape, a 3:4 portrait and a 16:9 photo, so the row must pick a shape and something gets cropped.
- Ask the agent afterwards, without leading, what surprised it about how the photos looked. Score ease 1 to 5 and record dead ends.
- A finding outside the decisions becomes an issue, filed only with the product owner's OK.
- Last step: stop every dev server started for this plan unless the product owner asked to keep it, and delete the scratch scripts, drawn photos, screenshots and logs the plan's work made.

**Tests that matter:**
- None new; `bun run verify` and `bun run test:editor` pass on the final tree.

**Done when:**
- Both runs publish two photos side by side and neither reports a surprise about Shape or cropping, or each one is filed.
- The plan and log are closed and the temporary files are gone.

**Verify:** Seed `pro-org` and publish a "Home" page with no photos through the API. The cold agent gets only the task wording and the photo folder. Afterwards: the storefront shows the photos side by side, `page_content` of the published version has two `/api/files/pages/<orgId>/` URLs and the Shape the agent ended with, and `page_image` has the rows. Nothing simulated.
