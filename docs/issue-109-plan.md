# Issue 109 plan

When nothing is selected in the page editor's Add panel, clicking a block places it at the top level after the last Section. Top-level blocks lack the `px-8` padding Sections add, so a Photos row placed that way is 32 px wider on each side than the content above it. The fix routes "Add with nothing selected" into the last root-level Section instead, which is what users expect.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-109-log.md](issue-109-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Placement fix | – | done | feat(web): route "Add with nothing selected" into the last root-level Section |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Fix: placement only (option B).** Change `placementFor` so that "Add" with nothing selected routes the block into the last root-level Section if that Section's slot accepts the type. No CSS padding change, no migration of existing pages.
- **Sections only.** The last-Section check applies only to `WRAPPER.type` ("Section"), not Hero or Columns at the top level.
- **Existing pages are left as-is.** No repair of published pages that already have a top-level Photos block.

### Defaults (not yet confirmed; change only if asked)

1. `addHint` is updated alongside `placementFor` so the hint text matches the new placement (otherwise the hint would still say "at the end of the page" while blocks actually land inside the Section).

## Standing notes

Verified facts the remaining phase relies on. Don't check them again.

- `ROOT_ALLOW = ["Section", "Hero", "Services", "Photos", "Booking"]` — defined in `Sinwy.Shared/types/page/blocks/blocks.ts:262`.
- `Section.items.allow = [...CONTENT, "Columns", "Photos"]` where `CONTENT = ["Heading", "RichText", "Image", "Button"]` — `blocks.ts:49`.
- Types that change placement with the fix (accepted by Section.items AND currently placed at root when nothing is selected): Photos (in rootAllow), Image/Heading/RichText/Button/Columns (currently wrapped). Hero, Services, Booking, Section are in rootAllow but NOT in Section.items — no change for them.
- `WRAPPER = { type: "Section", slot: "items" }` — `block-actions.ts:295`.
- `findLast` is already used in this codebase (`calendar.ts:127`, `customer-booking.ts:48`).
- The `addHint` test page has `s1`, `s2` (Section), `hero-1` (Hero) at root. The last Section is `s2` (untitled). `named(content, s2)` = "the Section".
- The `placementFor` test page has `s1`, `s2` (Section) at root, both Sections. Last item is `s2` (empty). `placementFor(page(), "Image", null)` currently returns `{ zone: ROOT_ZONE, index: 2, wrap: true }`; after fix it returns `{ zone: "s2:items", index: 0 }`.

---

## Phase 1: Placement fix

**Goal:** When nothing is selected, clicking a block in the Add panel places it at the end of the last root-level Section (if that Section accepts the type), not at the end of the page.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts` — `placementFor` (line 307), `addHint` (line 347), inner `destinationOf` (line 364), `ordered` array (line 378)
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts` — `placementFor` describe (line 831), `addHint` describe (line 905), inner `landing` helper (line 942), "words each selection's hint" expectation (line 973)

**Steps:**
- In `placementFor`, after `if (inside) return inside`, add a guard for `!selected`: use `content.findLast(b => b.type === WRAPPER.type)` to find the last root-level Section; if found and `slotAccepts` returns true for `${section.id}:${WRAPPER.slot}`, return `{ zone, index: childrenIn(section, WRAPPER.slot).length }`. Do not change any path where `selected !== null`.
- In `addHint`'s inner `destinationOf`, add a case for `!item && placement.zone !== ROOT_ZONE`: return `` `into:${splitZone(placement.zone).parentId}` ``. `splitZone` is already a module-level function; it's not exported but `destinationOf` is a closure inside `addHint` so it has access.
- In `addHint`'s `ordered` array: when `!item` (nothing selected), replace the `item ? [\`into:${item.props.id}\`] : []` branch with `[...reached].filter(d => d.startsWith("into:"))`. This surfaces any "into:xxx" destinations from `reached` as the first ordered entries.
- In the test's `landing` helper (line 942), when `!item`: if `placement.zone !== ROOT_ZONE` extract the parent id (`placement.zone.slice(0, placement.zone.lastIndexOf(":"))`) and find that block in root content via `zoneContent(content, ROOT_ZONE)!.find(...)`, then return `` [`at the end of ${named(content, parent)}`] ``. Fall through to `["at the end of the page"]` when zone is ROOT_ZONE.
- Update the `placementFor` test "wraps a block the top level refuses in a new Section" (line 892): `placementFor(page(), "Image", null)` now returns `{ zone: "s2:items", index: 0 }` (s2 is empty and accepts Image) — remove the `wrap:true` expectation. Add a case showing wrap still triggers when no Section exists in content (e.g., `placementFor([block("Hero", "hero-1", {items:[]})], "Image", null) → { zone: ROOT_ZONE, index: 1, wrap: true }`).
- Update or add a `placementFor` test for "nothing selected goes into last Section": `placementFor(page(), "Photos", null)` → `{ zone: "s2:items", index: 0 }`.
- Update the `addHint` "words each selection's hint" expectation for `nothing` from `"Add puts a block at the end of the page."` to `"Add puts a block at the end of the Section, or at the end of the page if it can't go there."` (s2 is untitled, named "the Section").

**Tests that matter:**
- Photos with nothing selected: lands in Section, not at root level.
- Hero (not accepted by Section.items) with nothing selected: still lands at root end.
- Block types that previously got wrap:true (Image, Heading, etc.) now land in the last Section directly.
- Wrap still fires when content has no Section.
- addHint's "names every destination" test (line 959): `landings.size` for nothing-selected changes from 1 to 2 (section-bound types vs root-bound types), and both clauses appear in the hint.

**Done when:**
- `bun run verify` exits 0 with no new warnings.

**Verify:**
Seed scenario: any org. Open the page editor with a page that has at least one Section ("Our salon"). With no block selected, open Add and click Photos. The Photos block should land inside the Section (visible in the Layers panel), not after it at the top level. The live page should show Photos aligned with the Section content, not wider.
