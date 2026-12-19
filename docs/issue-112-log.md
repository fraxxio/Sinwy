# Issue #112 log

Finished phases for [issue-112-plan.md](issue-112-plan.md).

---

## Phase 1: Overflow menu for block bar actions

**Goal:** The block bar's Duplicate and Delete actions are always behind a single •••/kebab overflow button, so the breadcrumb and actions never overlap at any block width.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts` — `Breadcrumb` type (line 195), `breadcrumb()` function (lines 198-210), `ownName()` (lines 212-224)
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx` — imports (lines 1-30), `BlockActionBar` function (lines 237-302); `useCornerPlacement` and its `data-compact` logic (lines 170-229) need no changes
- `Sinwy.WebFrontend/src/shared/components/ui/dropdown-menu.tsx` — read exports before importing; needed: `DropdownMenu`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuItem`, `DropdownMenuSeparator`

**Steps:**
- In `block-actions.ts`, add `isPhotoSlot: boolean` to the `Breadcrumb` type. In `breadcrumb()`, set it from `parent?.type === "Photos"` — `parent` is already available from `findWithParent`.
- In `BlockChrome.tsx`, import `EllipsisIcon` from `lucide-react` and the needed `DropdownMenu*` exports from `#/shared/components/ui/dropdown-menu`.
- In `BlockActionBar`, read `crumb?.isPhotoSlot` to build the two labels: `duplicateLabel` ("Duplicate photo" or "Duplicate") and `deleteLabel` ("Delete photo" or "Delete").
- Replace the existing `<ActionBar.Group>` that holds the two buttons with a `DropdownMenu`. The trigger must follow the Base UI `render` prop pattern (see `ServiceActions.tsx:107-118`): pass an `ActionBar.Action` (or a `Button` if `ActionBar.Action` doesn't forward its ref) as the `render` value and place `<EllipsisIcon />` as the child. Set `label="Block actions"` on the trigger's rendered element.
- The `DropdownMenuContent` should have `align="end"` and two `DropdownMenuItem` entries: Duplicate with `<CopyPlusIcon />` and `onClick={actions.duplicate}`, and Delete with `<Trash2Icon />`, `variant="destructive"`, and `onClick={actions.remove}`. A `DropdownMenuSeparator` between them is optional but matches the existing `ServiceActions` pattern.
- Keep the `group-data-compact:sr-only` spans removed (they lived inside the old two-button group and no longer exist). The `data-compact` attribute and `useCornerPlacement` logic stay completely unchanged.
- Run `bun run verify`. Fix any type errors or Biome complaints before committing.

**Tests that matter:**
- Clicking "Duplicate photo" on a photo inside a Photos row duplicates that photo slot, not the whole Photos block.
- Clicking "Delete photo" on a photo removes the correct slot.
- Keyboard shortcuts for duplicate/delete (`useBlockActions` hotkeys) still fire independently of the UI buttons.
- On a non-photo block, the menu shows "Duplicate" and "Delete" (no "photo" suffix).

**Done when:**
- At 1440px with a Photos block in a 3-photo layout, selecting any photo shows the bar with breadcrumb + single •••/kebab button, with no visual overlap.
- Opening the overflow menu on a photo slot shows "Duplicate photo" and "Delete photo".
- Opening the overflow menu on any other block type shows "Duplicate" and "Delete".
- `bun run verify` exits 0.

**Verify:** Seed a page with a Photos block containing 3 images. At 1440px viewport width, select a photo in the row and confirm the bar shows a breadcrumb and a single •••/ellipsis button without overlap. Open the overflow menu and confirm items read "Duplicate photo" and "Delete photo". Click "Duplicate photo" and confirm a new photo slot appears. Select a top-level block (e.g., a Section or Heading) and open its overflow menu; confirm items read "Duplicate" and "Delete" with no "photo" suffix. No DB or Polar changes; this is UI-only.

### Log (2026-12-19, `feat(web): replace block bar duplicate/delete buttons with overflow menu`)

- Shipped: `Breadcrumb` type extended with `isPhotoSlot: boolean`; `breadcrumb()` returns it from `parent?.type === "Photos"`; `BlockActionBar` replaces the two-button `ActionBar.Group` with a `DropdownMenu` trigger (`Button` with `EllipsisIcon`) and two items labelled "Duplicate photo"/"Delete photo" for photo slots, "Duplicate"/"Delete" otherwise; existing test assertions updated with `isPhotoSlot`.
- Differs from plan: used `Button` (not `ActionBar.Action`) as the `render` prop value for `DropdownMenuTrigger` — `ActionBar.Action` requires `children` and can't be used as a bare element in the render prop.
- Checked in the running app: at 1440px, photo slot shows breadcrumb + single ••• button with no overlap; overflow menu on photo slot shows "Duplicate photo"/"Delete photo"; "Duplicate photo" adds a 4th slot; overflow menu on Photos block (top-level) shows "Duplicate"/"Delete" with no photo suffix.
