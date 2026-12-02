# Empty photo slots plan

An owner sees at a glance that an empty photo slot is waiting for a photo and how to fill it (issue #87, under #73). In #80's usability rerun of task 3, the empty Image placeholders were faint and only said "Image", and the Photos panel gave no hint, so the agent had to guess. Done when a cold agent rerunning task 3 fills both slots with no guessing.

All phases are done; the plan is closed. Finished phases and their logs are in [empty-photo-slots-log.md](empty-photo-slots-log.md). Follow-ups: #97–#102, and a note on #89.

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Empty Image placeholder on the canvas | – | done | `feat(web): show "Add a photo" in empty photo slots in the page editor` |
| 2 | Photos panel: hint and photo list | – | done | `feat(web): list the Photos block's photos in the page editor's settings panel` |
| 3 | Usability rerun: task 3, and cleanup (research) | 1, 2 | done | `feat(web, shared): open the file picker from a Photos slot's Add and call the Image block "Photo"` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **A click on an empty slot still only selects it.** The placeholder says what to do ("Add a photo"), and the upload stays in the settings panel. No file picker opens from the canvas.
- **The Photos panel shows a hint and a photo list.** Above Photos' fields: a line telling the owner to click a photo on the page or pick one below, then one row per slot ("Photo 1", empty or set) with a button that selects that slot. An empty slot's "Add" also opens the file picker (changed in Phase 3); "Change" only selects.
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
- **Manifest.** Photos (`Sinwy.Shared/types/page/blocks/blocks.ts` ~L187) has `gap`, `phoneLayout` (default Stacked, kept by the product owner) and slot `items` (allow `["Image"]`, default two square Images). The Image block's label is "Photo" (type stays `Image`); its `src` field is labelled "Photo".
- **Settings panel.** `RightPanel` (`page-editor/EditorLayout.tsx`) renders `<BlockToolbar />`, then in the scroll area `<PhotoSlots />` (its list only for a selected Photos block; helper `photoSlots` in `images.ts`; its hidden file input stays mounted for any selection so "Add" can upload after selecting the slot) and `<Puck.Fields />`. The Image panel field is `image-field.tsx`: empty state "Drop a photo here", upload input "Upload photo". Uploading into one slot sets the whole row's shape (intended).
- **Delete toast covers the toolbar.** Toasts sit top-right over the settings panel; after a delete the toast hides "Select parent block" for ~10s. Escape selects the parent instead. The publish toast covers Move up/down the same way; filed as #99.
- **Canvas labels.** `canvasLabel` (`block-actions.ts` ~L131) names slots "Photo 1 in Photos" style; the publish dialog lists "Photo 1 in Photos · Has no photo".
- **Tests.** Editor e2e: `bun run test:editor` needs `bun run start:server` (:3001) and `bun run start:web` (:3000); 29 tests, ~2 min. The `photos` describe in `e2e/editor.e2e.ts` (org `photos`) has `emptyPhoto(id)` and `jpeg(page, w, h)`; its nested `empty slots` describe (org `photoSlots`) adds Photos by clicking a Heading then `editor.drawer` "Add Photos" `.last()`. Fixtures: `editor.canvas` (iframe), `editor.settings`, `editor.selected`, `editor.drawer`.
- **Adding Photos.** On an empty page "Add Photos" puts it at the top level, not in a Section; with a Section's block selected it lands in that Section. Verify briefs should say which.
- **Running app.** Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `dev:login-as`. Image blocks can't be top-level; seed them inside a Section. Uploaded `src` uses the web app's origin (:3000). A scratch Playwright script must launch with `executablePath` from `.playwright/cli.config.json` (no bundled browser).
- **Task 3 method (from #80 Phase 5).** Cold agent with the `e2e-test` skill, owner wording, no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API with a scratch script; draw 2–3 photos in Chromium (landscape and portrait, one over 2 MB). Score ease 1–5 and record dead ends. Phase 3's two runs both scored 4 with no wrong clicks on the slots (Phase 3 log). A scratch script must send `origin: http://localhost:3000` with the session cookie, and a Button prop `style` is refused.

