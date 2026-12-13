# Move labels plan

The settings panel's Move buttons say what they move and match the direction the owner sees (issue #102, found in #87's task 3 rerun). Today a photo in a Photos row shows "Move up" / "Move down", though the row is side by side, and nothing says whether the photo or the whole Photos block moves. Done when a cold agent can say what each move button will do before clicking it.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [move-labels-log.md](move-labels-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Move buttons name what moves and follow the preview | – | done | `feat(web): name what each move button moves and follow the preview's direction` |
| 2 | Alt+← / Alt+→ move side-by-side photos | 1 | done | `feat(web): move a side-by-side photo with Alt+← and Alt+→` |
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

- **Where moves happen.** The panel's buttons are in `BlockToolbar` (`BlockChrome.tsx`), with text and icons from `moveLabels` (`block-actions.ts`); they and Alt+↑/↓ and Alt+←/→ (`useEditorHotkeys`, `use-block-actions.ts`) all call `blockActions().move`, which reorders only within the block's own slot. Alt+←/→ act only where `moveLabels`' axis is horizontal.
- **Keys and Chromium's Back.** Playwright-synthesised keys never trigger Chromium's own shortcuts, so e2e can't prove Alt+← doesn't go Back; real key events (Xvfb + xdotool via `nix-shell -p xvfb-run xdotool`) showed a handled Alt+← stays in the editor and an unhandled one goes Back (log, Phase 2).
- **E2E orgs.** Each `test.describe` uses its own seeded org (`global-setup.ts`, `stack.ts`) because a pro-org's plan caps its pages; adding a test to a full describe 409s on POST /pages in a later test. The `move buttons` describe (seed `moves`) has two tests. On the Phone preview the Photos block's bar covers the top of a photo; click it low.
- **Running app** (from the #87 and #101 plans). NixOS: `export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` before `start:server`, `test:editor` and `dev:*`, or `sharp` fails to load (`bun run verify`'s server tests too). The first `test:editor` after a cold backend start can time out in global setup's seed; rerun. Postgres may be down: `bun run db:up`. Seed with `bun run dev:seed-scenario pro-org` and log in with `bun run dev:login-as`. Only Section, Hero, Services, Photos and Booking can be top-level (`ROOT_ALLOW`); seed Image blocks inside Photos or a Section and Columns inside a Section. Saved content is in `page_content` (`page_id`, `version`, `content`); the editor autosaves each move as a new version. A scratch API script must send `origin: http://localhost:3000` with the session cookie.
- **Left running and lying around** (for Phase 3's cleanup). `start:server` (:3001) and `start:web` (:3000) from Phase 1 are still running, logs in `/tmp/movelabels/`. Scratch scripts, screenshots, auth-state copy and verify output are under `/tmp/movelabels/` (Phase 2's in `/tmp/movelabels/p2/`); the owner's storage state is `.playwright-cli/auth/lAgL0pmpXSVZpkRSQZ0jQifJRzek14JS.json`. Seeded org `seed-634ed77a` has page `move-labels-verify` (row saved Side by side, photos `photo-1`, `photo-3`, `photo-2`).
- **Task 3 method** (from #80, #87, #101). Cold agent (general-purpose with the `e2e-test` skill), owner wording, no UI hints. Seed the page through the API; draw photos in Chromium. Score ease 1 to 5 and record dead ends.

---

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
