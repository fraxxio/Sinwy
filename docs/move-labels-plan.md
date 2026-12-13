# Move labels plan

The settings panel's Move buttons say what they move and match the direction the owner sees (issue #102, found in #87's task 3 rerun). Today a photo in a Photos row shows "Move up" / "Move down", though the row is side by side, and nothing says whether the photo or the whole Photos block moves. Done when a cold agent can say what each move button will do before clicking it.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [move-labels-log.md](move-labels-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Move buttons name what moves and follow the preview | – | done | `feat(web): name what each move button moves and follow the preview's direction` |
| 2 | Alt+← / Alt+→ move side-by-side photos | 1 | todo | |
| 3 | Usability rerun and cleanup (research) | 2 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Photo directions follow the preview.** A photo in a Photos row shows ← "left" / → "right" while the canvas shows the row side by side, and ↑ "up" / ↓ "down" when the current preview stacks it (Phone preview with "On a phone: Stacked").
- **The button names what moves.** A block inside another block gets a scoped label ("Move photo left", "Move up in column"). A top-level block keeps "Move up" / "Move down".
- **Every nested block gets it.** Children of Photos, Columns, Section and Hero all use the scoped wording, by one rule.
- **The keyboard follows.** Alt+← / Alt+→ move a photo whose row is side by side. Alt+↑ / Alt+↓ keep moving every block, side-by-side photos included.

### Defaults (not yet confirmed; change only if asked)

1. Wording: photo side by side "Move photo left" / "Move photo right"; photo stacked "Move photo up" / "Move photo down"; a block in a Columns column "Move up in column" / "Move down in column"; in a Section "Move up in section"; in a Hero "Move up in hero" (the parent's block label, lowercased, and "column" for any Columns slot). Top level "Move up" / "Move down". Icons follow the direction (`ArrowLeftIcon` / `ArrowRightIcon` for side by side).
2. In a row of more than four photos, the last photo on a line still says "Move photo right"; moving it wraps it to the start of the next line, as reading order does. No special label.
3. "Stacked" is worked out from the data and the preview width, not measured in the DOM: the Photos block's `phoneLayout` is `stack` and the current viewport is narrower than Tailwind's `sm` (640px). Tablet (768) and Desktop are always side by side.
4. `refusedDropNotice` names the parent's own move buttons as the panel shows them for that parent (e.g. "or use Move up in section and Move down in section" when the parent is itself nested), from the same label function.
5. Moving a block to a neighbouring column or out of its parent stays drag-only. No new buttons, and the existing Select parent block button stays as it is.
6. Alt+← / Alt+→ do nothing (and aren't prevented) on any block whose labels aren't left / right, so the browser keeps its own use of them.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Where moves happen.** The panel's buttons are in `BlockToolbar` (`Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/BlockChrome.tsx`); `first` / `last` disable them, and their text and icons come from `moveLabels`. They call `actions.move(-1 | 1)` in `use-block-actions.ts` (`blockActions().move`), which reorders only within the block's own slot via `moveTarget` (`block-actions.ts`). The canvas action bar (`BlockActionBar`, same file) has no move buttons, only the drag handle.
- **Axis and wording.** `moveLabels(content, selector, viewportWidth)` in `block-actions.ts` returns `{ axis, back, forward }`; `axis` is `"horizontal"` only for a photo in a Photos row that the preview shows side by side (`SMALL_SCREEN` = 640, Tailwind's `sm`). `VIEWPORTS` are Desktop 1280, Tablet 768, Phone 375; read the current width with `getPuck().appState.ui.viewports.current.width` (it can be non-numeric in Puck's type; `BlockToolbar` treats that as wide).
- **Keys are listed** in `useEditorHotkeys`' doc comment (`use-block-actions.ts` ~line 367) and in `.agents/skills/e2e-test/references/app-map.md` line 32.
- **Keyboard.** `useEditorHotkeys` (`use-block-actions.ts` ~lines 371-400) runs on the host page and inside the canvas iframe; Alt+↑ / Alt+↓ are matched before the generic `altKey` bail-out, and only handled keys get `preventDefault`. An existing e2e test presses `Alt+ArrowDown` (`editor.e2e.ts` ~line 319).
- **E2E orgs.** Each `test.describe` uses its own seeded org (`global-setup.ts`, `stack.ts`) because a pro-org's plan caps its pages; adding a test to a full describe 409s on POST /pages in a later test. The `move buttons` describe (seed `moves`, `editor.e2e.ts` ~line 1177) has one test and room for more. On the Phone preview the Photos block's bar covers the top of a photo; click it low (log, Phase 1).
- **Running app** (from the #87 and #101 plans). NixOS: `export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` before `start:server`, `test:editor` and `dev:*`, or `sharp` fails to load (`bun run verify`'s server tests too). The first `test:editor` after a cold backend start can time out in global setup's seed; rerun. Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `bun run dev:login-as`. Only Section, Hero, Services, Photos and Booking can be top-level (`ROOT_ALLOW`); seed Image blocks inside Photos or a Section and Columns inside a Section. Saved content is in `page_content`. A scratch API script must send `origin: http://localhost:3000` with the session cookie.
- **Left running and lying around** (for Phase 3's cleanup). Phase 1 started `start:server` and `start:web` (logs in `/tmp/movelabels/`); its scratch files, screenshots and auth-state copy are under `/tmp/movelabels/`. Its Verify seeded org `seed-634ed77a` with page `move-labels-verify`, which Phase 2 can reuse.
- **Task 3 method** (from #80, #87, #101). Cold agent (general-purpose with the `e2e-test` skill), owner wording, no UI hints. Seed the page through the API; draw photos in Chromium. Score ease 1 to 5 and record dead ends.

---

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

---

## Phase 3: Usability rerun and cleanup (research)

**Goal:** Two cold runs say what each move button will do before clicking it, or the remaining confusion is filed.

**Files:** None to change unless a run finds a small fix within the decisions above. This plan and its log; `docs/user-flow-map.md` §13 (add the move buttons and keys to the editor's panel line if it lists panel actions).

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
