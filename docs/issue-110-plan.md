# Issue #110 — Page editor: duplicate Add buttons and nameless photo blocks for screen readers

## Status table
| Step | Status |
|------|--------|
| Fix 1: drawer bg copy → aria-hidden | done |
| Fix 2: canvas aria-labels | done |

## Standing notes

- `hideBackgroundCopy` in `DrawerCard` now sets `aria-hidden="true"` (not `inert`) on the `Drawer-draggableBg` parent. `inert` did not hide the element from Playwright's accessibility tree despite appearing set in the DOM; `aria-hidden` works reliably.
- Canvas aria-labels use `breadcrumb(content, id)?.own` (not `canvasLabel`). `canvasLabel` returns "Photo" for all Image blocks; `breadcrumb.own` returns "Photo 1", "Photo 2", etc. for images inside a Photos block via `ownName`.
- The `CanvasAriaLabels` component runs `useLayoutEffect` on `[doc, content]` changes — it re-stamps every `[data-puck-component]` after any edit.

---

## Log

### Fix 1: Drawer duplicate Add button
**Status: done** (confirmed working, `aria-hidden` approach)

Puck's `Drawer.Item` renders content in both a visible foreground (`draggableFg`) and a background copy (`Drawer-draggableBg`, `z-index: -1`). The `hideBackgroundCopy` ref in `DrawerCard` walks up to the nearest `[class*="Drawer-draggableBg"]` ancestor and sets `aria-hidden="true"` on it, removing its duplicate button from the accessibility tree.

### Fix 2: Canvas `role="button"` accessible names
**Status: done**

Added `CanvasAriaLabels` to `EditorCanvas.tsx`. It reads the Puck content via `usePuck` and the canvas iframe document via `useCanvasDocument`, then imperatively sets `aria-label` on each `[data-puck-component]` element using `breadcrumb(content, id)?.own`.

### Log (2026-12-18, `fix(web): add accessible names to canvas blocks and deduplicate drawer Add button`)
- Shipped: `CanvasAriaLabels` component in `EditorCanvas.tsx`; `hideBackgroundCopy` changed from `inert` to `aria-hidden`; e2e test in `accessibility names` describe block
- Differs from plan: `aria-hidden` used instead of `inert` for Fix 1 (inert did not suppress the element in Playwright's accessibility tree); `breadcrumb().own` used instead of `canvasLabel` for Fix 2 (canvasLabel returns "Photo" not "Photo 1" for images in a Photos row)
- Checked in the running app: e2e test passes — 1 "Add Photos" button accessible in drawer, `aria-label="Photos"` on Photos block, `aria-label="Photo 1"/"Photo 2"` on each photo slot
