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


## Phase 2: Alt+← / Alt+→ move side-by-side photos

**Goal:** With a photo selected in a side-by-side row, Alt+← and Alt+→ move it the way the buttons say.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/use-block-actions.ts`: `useEditorHotkeys` (~line 371) and its doc comment (~line 367); read the axis with `moveLabels` (`block-actions.ts` ~line 436) from the current content, selector and `getPuck().appState.ui.viewports.current.width`, inside `blockActions` or the hotkey handler.
- `Sinwy.WebFrontend/e2e/editor.e2e.ts`: the `move buttons` describe (~line 1177, seed `moves`), which already builds a side-by-side row and a Heading in a Section.
- `.agents/skills/e2e-test/references/app-map.md` line 32.

**Steps:**
- Match Alt+← / Alt+→ before the generic `altKey` bail-out, and handle them only when the selection's axis is horizontal (Default 6); otherwise leave `handled` false.
- Alt+↑ / Alt+↓ stay as they are for every block.
- Check in Chromium that the handled Alt+← doesn't also go Back, both with focus on the host page and inside the canvas iframe. If `preventDefault` doesn't stop it, don't ship the keys: stop and ask the product owner.

**Tests that matter:**
- E2E: Alt+→ on photo 1 of a side-by-side row moves it to second in the saved content and the page stays in the editor (URL unchanged). Alt+← on a Heading in a Section does nothing to the content.

**Done when:**
- The keys move side-by-side photos, nothing else changes, and the browser doesn't navigate.
- `bun run verify` and `bun run test:editor` pass.

**Verify:** Same seed as Phase 1. Select photo 1 at Desktop, press Alt+→: it's second on the canvas and still selected; press Alt+←: back first. URL unchanged. Switch to Phone (row stacked): Alt+→ does nothing, Alt+↓ moves it. Select a Heading in the Section, Alt+← does nothing. Save and check `page_content`. Nothing simulated except login.

### Log (2026-12-13, `feat(web): move a side-by-side photo with Alt+← and Alt+→`)
- Shipped: `blockActions().moveAxis()` reads `moveLabels`' axis for the selection at the current viewport width; `useEditorHotkeys` matches Alt+←/→ before the generic `altKey` bail-out and moves (and prevents the default) only when the axis is horizontal. Doc comment and the e2e-test app map list the keys. E2E test "Alt+← and Alt+→ move a photo along its side-by-side row and leave other blocks and the page alone" in the `move buttons` describe; the row it and the Phase 1 test share is `photoRow()`.
- Differs from plan: no unit test for `moveAxis` (it only reads `moveLabels`, which Phase 1 tests at every width). The "doesn't also go Back" check couldn't be done with Playwright: its synthesised keys never trigger Chromium's Back even unprevented and headed. It was done with real X key events instead: headed system Chromium under `xvfb-run` with `xdotool key alt+Left/alt+Right` (`nix-shell -p xvfb-run xdotool`). Handled Alt+←/→ moved the photo and kept the URL with focus in the canvas and on the host page, including Alt+← on the first photo; an unhandled Alt+← on a Heading went Back, as Default 6 wants. The e2e test's URL check therefore only guards against the app navigating.
- Checked in the running app: the whole Verify brief passed in a subagent run (Desktop Alt+→/← with focus in the canvas and on the host page, selection kept; Phone with the row Stacked: Alt+←/→ do nothing, Alt+↓/↑ move; Headings in the Section and in a column ignore Alt+←/→; saved `page_content` order checked). The brief said the row was saved Stacked; Phase 1's Verify had left it Side by side, so the agent switched it in the panel and back. No console, web or server errors. `bun run verify` exit 0; `bun run test:editor` 49 passed.

## Phase 3: Usability rerun and cleanup (research)

**Goal:** Two cold runs say what each move button will do before clicking it, or the remaining confusion is filed.

**Files:**
- None to change unless a run finds a small fix within the decisions above (labels: `moveLabels` in `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/block-actions.ts`; buttons: `BlockToolbar` in `BlockChrome.tsx`; keys: `useEditorHotkeys` in `use-block-actions.ts`).
- `docs/user-flow-map.md` §13 (~line 199): its tree has no move line; add one after the Photos branch, e.g. "├─ Move buttons in the panel name what moves (Move photo left/right, Move up in section, …); Alt+↑/↓, and Alt+←/→ for side-by-side photos".
- This plan and its log.

**Steps:**
- Seed `pro-org` with a published "Home" page through the API: a Section "Our salon" with a Photos row of three drawn photos showing big labels A, B, C, and a Section with a Heading "Opening hours" and a 2-column Columns block holding Headings "Address" then "Phone" in column 1 (Columns can't be top-level).
- Run twice, each with a fresh cold agent, owner wording only: "On my Home page, put photo C first in the 'Our salon' row, then in Opening hours put the phone number above the address. Before you click any button that moves something, write down what you expect it to do." Score ease 1 to 5 and record dead ends, and compare each written expectation with what happened.
- Ask afterwards, without leading, whether anything about moving things was unclear.
- A finding outside the decisions becomes an issue, filed only with the product owner's OK.
- Last step: stop every dev server started for this plan unless the product owner asked to keep it, and delete the scratch scripts, drawn photos, screenshots, page snapshots, console logs and auth states the plan's work made.

**Tests that matter:**
- None new; `bun run verify` and `bun run test:editor` pass on the final tree.

**Done when:**
- In both runs every written expectation matches what the button did, or each mismatch is filed.
- The plan and log are closed and the temporary files are gone.

**Verify:** The seed above; the cold agent gets only the task wording. Afterwards the published or saved `page_content` has the Photos `items` in C, A, B order and the column's Headings as "Phone", "Address". Nothing simulated except login.

### Log (2026-12-13, `docs: rerun the move labels usability task and close the move labels plan`)
- Shipped: no code. Two cold runs (general-purpose agents with the `e2e-test` skill, owner wording only, Desktop 1440×900), each on a fresh `pro-org` (`seed-25d6282f`, `seed-1d96074f`) with a published "Home" seeded through the API: Section "Our salon" (a Heading and a Photos row of three photos drawn in Chromium with big A, B, C, uploaded through `page-images`) and Section "Opening hours" (a Heading and a 2-column Columns block with Headings "Address" then "Phone" in column 1). Both runs selected C, clicked "Move photo left" twice, selected Phone, clicked "Move up in column" and published. All six written expectations matched (one place per click, the end's button greyed). Ease 5 and 4. Neither used the keyboard or drag. Asked afterwards, without leading, whether anything about moving was unclear: the bar covered the line Phone was moving past (both); "column" reads as builder jargon where the page shows a plain list (both); "Move photo left" doesn't say how far (run 1, guessed right); the Columns block and its Headings are named after the first heading and rename after the move (both); Undo stays enabled after publishing (both); the Alt shortcuts are nowhere on screen (run 1). Other dead ends: "Edit content" is a second step (already #121); the bar's crumbs drawn over its icons on a third-width photo (both). With the product owner's OK: comments on #112 (crumbs over icons) and #114 (the bar covers the block above a short Heading, against #98's rule), and new #123 (Columns naming, Layers slot order, the "in column" wording; Default 1 kept for now), #124 (Undo after publish) and #125 (move shortcuts not shown). `docs/user-flow-map.md` §13 has the move line.
- Differs from plan: two orgs seeded up front, one per run, so both start from the same page; the row's Section got an "Our salon" Heading so the owner's wording points at something visible. The product owner asked for comments on related open issues rather than new issues; #82 and #77 are closed, so #123 and #124 cite them instead.
- Checked in the running app: both runs end to end in Chromium, nothing simulated except login. Afterwards both orgs' published `page_content` (version 5) has the Photos `items` as `photo-C`, `photo-A`, `photo-B` and `column1` as "Phone", "Address", and the live page showed the same. No console errors, no new web or server log lines. `bun run verify` exit 0; `bun run test:editor` 49 passed. Then stopped Phase 1's `start:server` and `start:web`, deleted `/tmp/movelabels/` (every phase's scratch scripts, drawn photos, screenshots, verify output and the e2e backup) and the `.playwright-cli` page snapshots, console logs and the 148 auth states written since Phase 1 (logins and `test:editor` runs).
