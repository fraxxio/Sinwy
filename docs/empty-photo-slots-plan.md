# Empty photo slots plan

An owner sees at a glance that an empty photo slot is waiting for a photo and how to fill it (issue #87, under #73). In #80's usability rerun of task 3, the empty Image placeholders were faint and only said "Image", and the Photos panel gave no hint, so the agent had to guess. Done when a cold agent rerunning task 3 fills both slots with no guessing.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [empty-photo-slots-log.md](empty-photo-slots-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Empty Image placeholder on the canvas | – | done | `feat(web): show "Add a photo" in empty photo slots in the page editor` |
| 2 | Photos panel: hint and photo list | – | done | `feat(web): list the Photos block's photos in the page editor's settings panel` |
| 3 | Usability rerun: task 3, and cleanup (research) | 1, 2 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **A click on an empty slot still only selects it.** The placeholder says what to do ("Add a photo"), and the upload stays in the settings panel. No file picker opens from the canvas.
- **The Photos panel shows a hint and a photo list.** Above Photos' fields: a line telling the owner to click a photo on the page or pick one below, then one row per slot ("Photo 1", empty or set) with a button that selects that slot.
- **No "Uploading…" on the canvas.** The canvas placeholder stays static during an upload; the panel already shows progress.
- **The storefront shows nothing for an empty slot** (unchanged; issue scope).

### Defaults (not yet confirmed; change only if asked)

1. Canvas wording: "Add a photo" as the main line, with an image icon, and a second line "Click, then upload it on the right". The second line hides when the slot is too narrow to fit it (four photos in a row at Phone width).
2. Only the Image block's empty state changes. Services and Booking keep the shared `Placeholder`, and Hero's empty background image is unchanged.
3. The placeholder has its own background and text colours (card-like, dashed border at least 3:1 against its background, text at least 4.5:1), so it reads the same on Plain, Muted and Brand sections and with any brand colour.
4. Photo list rows: "Photo N", then "Empty" or a small thumbnail, then a button "Add" (empty) or "Change" (set), each with an accessible name that includes the photo number. "Set" means the same as on the canvas: `imageSrc(src)` is not null.
5. The floating toolbar is unchanged. If the rerun shows owners still clicking its label instead of the slot, file that separately.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Image render.** `BLOCK_RENDERS.Image` (`Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`) returns `EmptyImage` (~L197: card colours, "Add a photo", hint hidden under a 9rem container) when `imageSrc(src)` is null and `puck.isEditing`, otherwise null. Narrow square slots are taller than square (`min-h-24` wins over the aspect; deliberate, see Phase 1 log). Brand theming only overrides `--primary`, so `bg-card`/`text-muted-foreground` read the same on every tone.
- **Manifest.** Photos (`Sinwy.Shared/types/page/blocks/blocks.ts` ~L187) has `gap`, `phoneLayout` and slot `items` (allow `["Image"]`, default two square Images). Image's label is "Image"; its `src` field is labelled "Photo".
- **Settings panel.** `RightPanel` (`page-editor/EditorLayout.tsx`) renders `<BlockToolbar />`, then in the scroll area `<PhotoSlots />` (only for a selected Photos block; helper `photoSlots` in `images.ts`) and `<Puck.Fields />`. The Image panel field is `image-field.tsx`: empty state "Drop a photo here", upload input "Upload photo". Uploading into one slot sets the whole row's shape (intended).
- **Delete toast covers the toolbar.** Toasts sit top-right over the settings panel; after a delete the toast hides "Select parent block" for ~10s. Escape selects the parent instead. Watch for it in the rerun (Phase 2 log).
- **Canvas labels.** `canvasLabel` (`block-actions.ts` ~L131) names slots "Image 1 in Photos" style; the publish dialog lists "Image 1 in Photos · Has no photo".
- **Tests.** Editor e2e: `bun run test:editor` needs `bun run start:server` (:3001) and `bun run start:web` (:3000); 29 tests, ~2 min. The `photos` describe in `e2e/editor.e2e.ts` (org `photos`) has `emptyPhoto(id)` and `jpeg(page, w, h)`; its nested `empty slots` describe (org `photoSlots`) adds Photos by clicking a Heading then `editor.drawer` "Add Photos" `.last()`. Fixtures: `editor.canvas` (iframe), `editor.settings`, `editor.selected`, `editor.drawer`.
- **Adding Photos.** On an empty page "Add Photos" puts it at the top level, not in a Section; with a Section's block selected it lands in that Section. Verify briefs should say which.
- **Running app.** Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `dev:login-as`. Image blocks can't be top-level; seed them inside a Section. Uploaded `src` uses the web app's origin (:3000). A scratch Playwright script must launch with `executablePath` from `.playwright/cli.config.json` (no bundled browser).
- **Task 3 method (from #80 Phase 5).** Cold agent with the `e2e-test` skill, owner wording, no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API with a scratch script; draw 2–3 photos in Chromium (landscape and portrait, one over 2 MB). Score ease 1–5 and record dead ends. The last run scored 4; its path was Pages → "Home" → Edit content → Photos → Add → click each empty slot → Upload photo.

---

## Phase 3: Usability rerun: task 3, and cleanup (research)

**Goal:** a cold agent reruns task 3 and fills both slots with no guessing (the issue's Done when); the plan is closed out.

**Files:**
- Method: Standing notes, "Task 3 method". Servers may already be running from Phase 2 (logs in `/tmp/sinwy-p2/`); check :3000 and :3001 before starting them.
- Open findings: the publish dialog says visitors "would see them as they are" for empty photos, but they see nothing; a Section whose photos are all empty shows its tone as an empty band on the storefront (out of scope unless the product owner says otherwise); the delete toast covers "Select parent block" (Standing notes).
- Where findings land: `shared/components/page-builder/blocks.tsx` (`EmptyImage`), `page-editor/PhotoSlots.tsx` and `images.ts` (`photoSlots`) for the panel list, `page-editor/image-field.tsx`, `page-editor/BlockChrome.tsx` (toolbar), `Sinwy.Shared/types/page/blocks/blocks.ts` (labels).
- Cleanup: `/tmp/sinwy-p2/` (server/web logs, screenshots, `photo2.jpg`) and the seeded `pro-org` orgs from Phase 2's Verify.

**Steps:**
- Run task 3 per the method with a cold agent. Record its path, ease (1–5), and every moment it hesitated, guessed or clicked the wrong thing, especially around the slots, the toolbar label and the Photos panel.
- Fix small findings here; ask before filing larger ones as issues. Keep `bun run test:editor` green.
- Update `docs/user-flow-map.md` if it describes adding photos. Close out this plan's log.
- Final step: stop every dev server started during this plan's work unless the user asked to keep it running, and delete the scratch seed script, drawn photos, screenshots and browser logs.

**Tests that matter:**
- Any fix keeps `bun run test:editor` and `bun run verify` green.

**Done when:**
- The agent fills both slots without guessing (no wrong clicks on the toolbar or placeholder, no trying fields at random) and task 3 scores 5, or the remaining gaps are filed as issues with the product owner's OK.

**Verify:** Seed `pro-org` with a published "Home" page without photos (scratch script through the API). The cold agent is told only: "Put two photos of the salon side by side. The photos are in <folder>." Afterwards the storefront shows two photos in one row on desktop, the published `page_content` holds two `/api/files/pages/<orgId>/` URLs, and `page_image` has matching rows. Nothing is simulated except login.
