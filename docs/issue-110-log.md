# Issue #110 log

Back to the [plan](issue-110-plan.md).

## Phase 1: Hide the duplicate Add button and name the canvas blocks

### Log (2026-12-19, `fix(web): add accessible names to canvas blocks and deduplicate drawer Add button`)
- Shipped: `CanvasAriaLabels` in `EditorCanvas.tsx`; `inert` and `aria-hidden` on the drawer's background copy in `BlockDrawer.tsx`; two editor tests under "accessibility names".
- Differs from the first commit: it dropped `inert`, so the hidden button took focus, and blocks added while editing had no name. Both are fixed in a follow-up commit.
