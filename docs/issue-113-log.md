# Issue 113 log

Finished phases for [issue-113-plan.md](issue-113-plan.md).

---

## Phase 1: Bar above Photos + numbered panel heading

**Goal:** Selecting the whole Photos block places the bar above the grid, and selecting a photo inside it shows "Photo 1" / "Photo 2" in the settings panel heading.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`

### Log (2026-12-20, `feat(web): fix Photos bar placement and photo panel heading in page editor`)
- Shipped: `useCornerPlacement` gained a `forceAbove` parameter that bypasses the `fits` y-check and always uses the above-block formula; `BlockActionBar` passes `isPhotos` (derived from `s.selectedItem?.type === "Photos"`) as `forceAbove`; `BlockToolbar` computes `panelLabel` via `breadcrumb` and shows "Photo 1"/"Photo 2" for photos inside a Photos block while falling back to `typeLabel` for all other blocks.
- Differs from plan: none.
- Checked in the running app: bar appears above the Photos grid when the whole block is selected; individual photo selection shows "Photo 1"/"Photo 2" in the panel h2; Section block still shows "Section"; plain Heading block still shows "Heading". No console errors.
