# Block toolbar plan

In the page builder, the floating toolbar of a selected block sits over the end of the block above it, its "select parent" action is a bare up-arrow, and its label switches between "Photos" and "Photo" with nothing to say which is the whole block ([#98](https://github.com/fraxxio/Sinwy/issues/98)). This plan names the selection as a breadcrumb whose parent crumb selects the parent, then moves the bar inside the selected block's own corner. It ends with a cold rerun of the photos usability task.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [block-toolbar-log.md](block-toolbar-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Breadcrumb name and a labelled parent button in the bar | – | done | `feat(web): name the selected block as a breadcrumb in the page editor's action bar` |
| 2 | Bar inside the selected block's corner | 1 | done | `feat(web): place the page editor's block bar inside the selected block's corner` |
| 3 | Usability rerun of task 3, and cleanup (research) | 1, 2 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The bar sits inside the selected block's top-right corner.** It never covers another block, only a corner of the selected one. A block too small to hold the bar keeps it above, as today.
- **The bar names the selection as a breadcrumb.** A block inside another reads "Parent › Child", for example "Photos › Photo 2". The parent crumb is a button that selects the parent, with the tooltip "Select the whole Photos block", and it replaces Puck's bare up-arrow. A top-level block shows only its own name.

### Defaults (not yet confirmed; change only if asked)

1. The parent crumb is the parent's canvas name (`canvasLabel`, e.g. "Section · Find us" or "Photos"). The child crumb is its own name without the "in …" suffix, and a photo in Photos is "Photo N", numbered like the panel's list (`photoSlots`).
2. The parent crumb truncates first when the bar runs out of room. The child crumb, the drag handle, Duplicate and Delete always stay.
3. A block is "too small" when the bar, at its final width, doesn't fit inside the block with an 8px inset on the top and right. A photo narrower than the bar therefore keeps it above.
4. The settings panel is unchanged: its heading stays the block's label (the e2e `editor.selected` reads it), and its "Select parent block" button stays.
5. The hover name tag (`BlockOverlay`) is unchanged.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **The bar is `BlockActionBar` in `BlockChrome.tsx`** (`chromeOverrides.actionBar`), no Puck patch. The crumbs come from `breadcrumb()` in `block-actions.ts`. Puck's `parentAction` is no longer rendered.
- **How the bar is placed** (Phase 2 log): `useCornerPlacement` measures the selected `[data-puck-component]` and translates the bar 8 screen px inside its top-right corner, or just above it when the bar plus 8px doesn't fit. It re-places on every render, on scroll (capture, in the iframe) and on resize of the bar or the block. Puck draws a bar in every hovered block's overlay too, so `BlockOverlay` marks its root `data-block-overlay`/`data-selected-block`, and only the selected overlay's bar renders content and `data-block-bar`.
- **Puck's own `actions` div** keeps an invisible 16×36 iframe-px hit box above the selected block's top-right corner. Clicks there select nothing. It was left alone, because restyling it would mean overriding Puck's class names.
- **Puck's `ActionBar` parts take few props.** `ActionBar.Action` spreads `aria-*` onto its `<button title={label}>`, but its types refuse `style`, and it overwrites `className`. `ActionBar.Group` and `ActionBar.Label` take no props. Layout therefore lives on our own elements, such as the wrapper's `*:min-w-0`.
- **Rich text is edited in the settings panel** (custom `richtext` field in `editor-fields.tsx`), not on the canvas, so a bar over the selected block never covers a caret.
- **The canvas is an iframe.** The bar renders in the iframe's document, so `useCornerPlacement` measures and listens there. The e2e helpers reach it through `editor.canvas`.
- **e2e:** `editor.selected` is the settings panel's `h2`. The "action bar" describe has `box`, `overlaps` and `inCorner` helpers at module scope. The drag-handle test (`editor.e2e.ts` › on Professional, "…a block moves by its handle") drags `[data-puck-drag-handle]` inside the bar. "Select parent block" is the panel's button, not the bar's. Bar tests live in the "action bar" describe, which has its own seed org, `bar`. `clickPage` is at module scope. Each seed org is a `pro-org` with a page cap, so a new describe that creates pages needs its own seed in `global-setup.ts` and `stack.ts`.
- **Placement seen in the running app** (Phase 2 verify, desktop zoom ≈0.6): photos, the Photos block and Sections hold the bar inside. A one-line Text (31px tall) is too short, so its bar sits above it, in its Section's top padding beside the heading. The end of the "About us" paragraph stays readable. A 4-photo row has photos too narrow for the bar.
- **`bun run verify` and `bun run test:editor` on this NixOS box** need a 64-bit `gcc-*-lib/lib` from `/nix/store` on `LD_LIBRARY_PATH` (sharp loads `libstdc++.so.6`), for the backend and for the spec's seeding. `/nix/store/1xw5xccqqh1xw3mvd70hyil6x418wxcm-gcc-14.3.0-lib/lib` works. The spec needs `bun run start:server` (:3001) and `bun run start:web` (:3000) already running.
- **Task 3 method (from #80 and #87).** A cold agent with the `e2e-test` skill gets owner wording and no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." Seed a published "Home" page with no photos through the API with a scratch script. The page needs an "About us" Section with a paragraph long enough to reach the right edge just above the Photos section. Draw 2–3 photos in Chromium (landscape and portrait, one over 2 MB). Score ease 1–5 and record dead ends. A scratch script must send `origin: http://localhost:3000` with the session cookie, and a Button prop `style` is refused. The last two runs scored 4 and named the bar over the text and "Image"/"Photo" (since renamed) as friction.

---

## Phase 3: Usability rerun of task 3, and cleanup (research)

**Goal:** a cold agent reruns task 3 and doesn't mention the toolbar hiding text or an unclear icon (the issue's Done when).

**Files:**
- Method: Standing notes, "Task 3 method". The dev servers on :3000 and :3001 were already running before Phase 2, and they log to `/tmp/sinwy-web.log` and `/tmp/sinwy-server.log`. Ask the user before stopping them in the final step.
- Where findings land: `…/page-editor/BlockChrome.tsx` (`BlockActionBar`, `useCornerPlacement`, `BlockOverlay`), `block-actions.ts` (`breadcrumb`, `canvasLabel`). Its e2e tests are in `e2e/editor.e2e.ts`, in the "action bar" describe (seed `bar`).
- Left from Phase 2's verify, to delete in cleanup: seeded org `ed13ac67-a764-462d-88c0-a49e3d2c6944` (slug `seed-326624e8`) and its page `ad8910e8-b853-4742-9d57-64cc5dce6f0c`, `/tmp/bar-verify/`, and `.playwright-cli/auth/bCTSXFAcwVeZ3EjoeuE0RvS5bUDBIflK.json`.

**Steps:**
- Run task 3 per the method with a cold agent. Record its path, its ease (1–5), and every moment it hesitated, guessed or clicked the wrong thing, especially around the bar, its crumbs and which thing is selected.
- Fix small findings here. Ask before filing larger ones as issues. Keep `bun run test:editor` green.
- Close out this plan's log, and comment on #98 with the result only with the user's approval.
- Final step: stop every dev server started during this plan's work unless the user asked to keep it running. Delete the scratch seed script, drawn photos, screenshots, browser logs and the seeded orgs.

**Tests that matter:**
- Any fix keeps `bun run test:editor` and `bun run verify` green.

**Done when:**
- The agent finishes the task without mentioning the bar covering text or an unclear icon, or the remaining gaps are filed as issues with the product owner's OK.

**Verify:** Seed `pro-org` with a published "Home" page without photos, per the method. The cold agent is told only: "Put two photos of the salon side by side. The photos are in <folder>." Afterwards the storefront shows two photos in one row on desktop, the published `page_content` holds two `/api/files/pages/<orgId>/` URLs, and `page_image` has matching rows. Nothing is simulated except login.
