# Move labels log

Finished phases of the [move labels plan](move-labels-plan.md).


## Phase 1: Move buttons name what moves and follow the preview

**Goal:** The settings panel's two move buttons say which block moves, within what, and in the direction the canvas shows.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts`: new pure function next to `moveTarget` (e.g. `moveLabels(content, selector, viewportWidth)`) returning both labels and the axis (`"vertical" | "horizontal"`); `refusedDropNotice` uses it for the parent.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`: `BlockToolbar` reads the labels and axis and picks the icons.
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/page-editor-actions.test.ts`: `describe("moveTarget")` (~line 98) and the `refusedDropNotice` case (~line 432).
- `Sinwy.WebFrontend/e2e/editor.e2e.ts`: the test at ~line 1180, plus a new test near the other Photos tests (`photoBlock` helper ~line 22).

**Steps:**
- One function decides axis and wording for any selector, per Decisions and Defaults 1 and 3. Keep the 640 threshold as a named constant with a one-line comment tying it to Tailwind's `sm`.
- `BlockToolbar` passes the current viewport width; labels change live when the owner switches preview or the Photos block's "On a phone" setting.
- Disabled state (`first` / `last`) stays as it is.
- Check the scoped labels fit the panel's two-column button grid at Desktop width without truncating; if the longest ("Move down in column", "Move photo right") doesn't fit, let the two move buttons wrap their text rather than shorten the wording.
- `refusedDropNotice` names the parent's buttons via the same function (Default 4); update its test's expected string.

**Tests that matter:**
- Unit: each parent type (root, Section, Hero, Columns column, Photos), a Photos row nested in a Section (the photo's parent is Photos, not Section), Photos at Phone width with `stack` vs `row`, and at Tablet width with `stack` (side by side).
- E2E: a photo in a Photos row at Desktop shows "Move photo left" / "Move photo right"; clicking "Move photo right" swaps the photos in the saved content; switching to the Phone preview shows "Move photo up" / "Move photo down"; a heading in a Columns column shows "Move up in column". The updated toast test still passes.

**Done when:**
- Every nested block's move buttons name their scope, and a photo's direction matches the preview it's shown in.
- `bun run verify` and `bun run test:editor` pass.

**Verify:** Seed `pro-org`; create a page through the API with a Section "Our salon" holding a Photos row of three filled photos, and a Section "Opening hours" (a Heading, then a 2-column Columns block with two Headings in column 1; Columns can't be top-level). In the editor at Desktop: select photo 2, the panel shows "Move photo left" / "Move photo right"; click "Move photo right", the canvas shows it third; Save, and `page_content`'s Photos `items` order has it last. Switch to Phone: the same photo shows "Move photo up" / "Move photo down" (up enabled, down disabled). Set the row's "On a phone" to "Side by side": back to left / right. Select the first Heading in the column: "Move up in column" (disabled) / "Move down in column". Select the Section: "Move up" / "Move down". Nothing simulated except login.

### Log (2026-12-13, `feat(web): name what each move button moves and follow the preview's direction`)
- Shipped: `moveLabels(content, selector, viewportWidth)` and `SMALL_SCREEN` (640) in `block-actions.ts`, returning `{ axis, back, forward }`; `BlockToolbar` shows them with ←/→ icons for a horizontal axis. `refusedDropNotice` names the parent's buttons through it ("…or use Move up in section and Move down in section." for a Columns in a Section). Unit tests for every parent type, the phone/tablet widths and 639/640; e2e test "the move buttons name what moves and follow the preview…" in a new `move buttons` describe.
- Differs from plan: "Move down in column" (and the photo labels) don't fit half the 320px panel, so the two move buttons wrap onto two lines (`WRAPS` in `BlockChrome.tsx`). The new e2e test runs in its own seed org `moves` (added to `global-setup.ts` and `stack.ts`): adding it to `photos` pushed that org past the plan's page cap (409 on POST /pages in a later test). The toast test was renamed to "…leaves the settings panel's move buttons uncovered and working".
- Checked in the running app: the whole Verify brief passed in a subagent run (Desktop left/right and the saved order, Phone up/down, "Side by side" back to left/right, column and Section labels). The wrapped buttons show their whole text with no overflow; there were no console or server errors. `bun run verify` exit 0; `bun run test:editor` 48 passed.
