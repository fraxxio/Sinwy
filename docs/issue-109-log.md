# Issue 109 log

Plan: [issue-109-plan.md](issue-109-plan.md)

---

## Phase 1: Placement fix

**Goal:** When nothing is selected, clicking a block in the Add panel places it at the end of the last root-level Section (if that Section accepts the type), not at the end of the page.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts` — `placementFor` (line 307), `addHint` (line 347), inner `destinationOf` (line 364), `ordered` array (line 378)
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts` — `placementFor` describe (line 831), `addHint` describe (line 905), inner `landing` helper (line 942), "words each selection's hint" expectation (line 973)

### Log (2026-12-18, `feat(web): route "Add with nothing selected" into the last root-level Section`)

- Shipped: `placementFor` now finds the last root-level Section with `content.findLast` and routes into it when `selected === null` and `slotAccepts` returns true; `addHint`'s `destinationOf` returns `into:<parentId>` for non-root zones when nothing is selected; `ordered` surfaces `into:*` entries from `reached` when `item` is undefined.
- Differs from plan: none.
- Checked in the running app: not checked in browser — verify step is part of a separate e2e pass.
