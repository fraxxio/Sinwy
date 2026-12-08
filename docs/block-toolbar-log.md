# Block toolbar log

Finished phases of the [block toolbar plan](block-toolbar-plan.md), each with its spec and log entry.


---

## Phase 1: Breadcrumb name and a labelled parent button in the bar

**Goal:** the bar reads "Photos › Photo 2" for a selected photo and "Photos" for a top-level Photos block. Clicking the "Photos" crumb selects the whole block. The bare up-arrow is gone.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`: `BlockActionBar`, `chromeOverrides.actionBar`, `useCanvasLabel`.
- `…/page-editor/block-actions.ts`: `canvasLabel`, `labelWithin`, `labelOf`, `findWithParent`, `blockTitle`. Add the pure breadcrumb helper here.
- `…/page-editor/images.ts`: `photoSlots` (numbering).
- `…/page-editor/use-block-actions.ts`: `selectParent` (~line 173).
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts` (unit tests for `block-actions.ts`).
- `Sinwy.WebFrontend/e2e/editor.e2e.ts` › clicking (`clickPage` already has a titled Section with a Photo, and a Photos block in a Section).

**Steps:**
- Add a pure helper in `block-actions.ts` that returns, for a block id, `{ parent: string | null, own: string }` per Defaults 1. The parent is `null` at the root. Keep `canvasLabel` as it is, because Layers, toasts and the hover tag use it.
- In `BlockActionBar`, drop Puck's `parentAction` and `ActionBar.Label`. Render the parent crumb as an `ActionBar.Action` with `aria-label` and `title` "Select the whole <parent> block", then a "›" separator, then the own crumb as a label. A top-level block shows only the own crumb.
- The parent crumb shows text, not an icon, and truncates with an ellipsis (Defaults 2). Give the bar a max width so a long section title can't stretch it.
- Clicking the crumb must select only: no history entry, no save.

**Tests that matter:**
- Unit: the helper for a root block, a Heading in a titled Section, a photo in Photos ("Photo 2"), Photos in a titled Section, and an id that isn't found.
- e2e (clicking): select `gallery-2`, and the bar reads "Photos › Photo 2". The crumb button named "Select the whole Photos block" selects Photos (panel `h2` "Photos"), and Undo stays disabled. Select `intro-title`, and the bar shows no parent crumb.
- The handle drag test still passes.

**Done when:**
- The bar shows the breadcrumb and the parent crumb selects the parent. `bun run verify` and `bun run test:editor` pass.

**Verify:** Seed a `pro-org` owner with a page (scratch script through the API) that has a Section titled "About us" with a long Text paragraph, then a Section with a Photos block of two photos, one filled and one empty. Log in, open the page in the editor, and click the second photo. The bar reads "Photos › Photo 2", with no bare arrow. Hover "Photos": the tooltip reads "Select the whole Photos block". Click it: the panel heading is "Photos", and the bar reads "Section › Photos" or the Section's titled name. Undo stays disabled, and the page's latest version in the DB is unchanged. Nothing is simulated except login.

### Log (2026-12-08, `feat(web): name the selected block as a breadcrumb in the page editor's action bar`)
- Shipped:
  - `breadcrumb(content, id)` in `block-actions.ts` returns `{ parent, own }`. The parent is the parent's `canvasLabel`. The own name is `labelWithin(block, null)`, and a photo in Photos is "Photo N" from `photoSlots`.
  - `BlockActionBar` renders the drag handle, then the parent crumb as an `ActionBar.Action` with title and aria-label "Select the whole <parent> block", which calls `selectParent`. After it come "›", the own crumb, Duplicate and Delete.
  - Within the wrapper's `max-w-80`, the parent crumb truncates first. The own crumb is `shrink-0`, capped at `max-w-48`.
  - Unit tests are in `describe("breadcrumb")`. A new e2e test is in the "action bar" describe.
- Differs from plan:
  - The e2e step "select `intro-title`, no parent crumb" was wrong, because `intro-title` is a Heading inside the "Welcome in" Section. The test asserts "Section · Welcome in › Heading" for it, and "Section · Welcome in" with no crumb button for the top-level `intro` Section.
  - The refused-drop toast said "click ⮤ in the bar above the Heading". It now names the crumb: "click “Section · Find us” in the Heading's bar".
  - The new test got its own seed org, `bar`, because a sixth page went over the `clicks` org's page cap.
  - Per Defaults 1, a parent inside a titled Section is named with the suffix. For example, a photo's crumb reads "Photos in Our salon", and the tooltip reads "Select the whole Section · About us block". This wording is awkward, but it was left for the product owner to decide.
- Checked in the running app (subagent, seeded `pro-org` page with "About us" text and Photos):
  - Photo 2 selected shows "Photos › Photo 2", with no up-arrow, and the tooltip attribute is "Select the whole Photos block".
  - Clicking the crumb selects Photos, and the bar then reads "Section › Photos". Undo stays disabled, and `page_content` stays at version 2 with the same md5.
  - The About text shows "Section · About us › Text".
  - There were no console or log errors.
  - Not checked: the native tooltip drawn on screen (headless), and crumb truncation (no name was long enough).
