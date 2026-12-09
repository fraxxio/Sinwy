# Block toolbar plan

In the page builder, the floating toolbar of a selected block sits over the end of the block above it, its "select parent" action is a bare up-arrow, and its label switches between "Photos" and "Photo" with nothing to say which is the whole block ([#98](https://github.com/fraxxio/Sinwy/issues/98)). This plan names the selection as a breadcrumb whose parent crumb selects the parent, then moves the bar inside the selected block's own corner. It ends with a cold rerun of the photos usability task.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [block-toolbar-log.md](block-toolbar-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Breadcrumb name and a labelled parent button in the bar | – | done | `feat(web): name the selected block as a breadcrumb in the page editor's action bar` |
| 2 | Bar inside the selected block's corner | 1 | done | `feat(web): place the page editor's block bar inside the selected block's corner` |
| 3 | Usability rerun of task 3, and cleanup (research) | 1, 2 | done | `feat(web): label the page editor block bar's Duplicate and Delete where they fit` |

All phases are done. The remaining bar gaps are #112 (icon-only actions on narrow blocks), #113 (a selected Photos block's bar sits on its last photo) and #114 (the bar covers short photos in Phone preview).

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The bar sits inside the selected block's top-right corner.** It never covers another block, only a corner of the selected one. A block too small to hold the bar keeps it above, as today.
- **The bar names the selection as a breadcrumb.** A block inside another reads "Parent › Child", for example "Photos › Photo 2". The parent crumb is a button that selects the parent, with the tooltip "Select the whole Photos block", and it replaces Puck's bare up-arrow. A top-level block shows only its own name.
- **Duplicate and Delete show text labels when they fit** (Phase 3). In a block too narrow for the labelled bar, the labels collapse to icons, then the parent crumb truncates, and only then does the bar move above. A bar above a block is always icon-only.

### Defaults (not yet confirmed; change only if asked)

1. The parent crumb is the parent's canvas name (`canvasLabel`, e.g. "Section · Find us" or "Photos"). The child crumb is its own name without the "in …" suffix, and a photo in Photos is "Photo N", numbered like the panel's list (`photoSlots`).
2. The parent crumb truncates first when the bar runs out of room, down to 48px (about "Pho…"). The child crumb, the drag handle, Duplicate and Delete always stay.
3. A block is "too small" when the icon-only bar, with the parent crumb at its minimum, doesn't fit inside the block with an 8px inset on the top and right.
4. The settings panel is unchanged: its heading stays the block's label (the e2e `editor.selected` reads it), and its "Select parent block" button stays.
5. The hover name tag (`BlockOverlay`) is unchanged.

## Standing notes

Verified facts and gotchas for follow-up work on the bar. Log entries hold the detail.

- **The bar is `BlockActionBar` in `BlockChrome.tsx`** (`chromeOverrides.actionBar`), no Puck patch. The crumbs come from `breadcrumb()` in `block-actions.ts`, inside `[data-block-crumbs]`. Puck's `parentAction` is not rendered.
- **How the bar is placed:** `useCornerPlacement`'s `place()` measures the selected `[data-puck-component]`. It sets `data-compact` when the labelled bar's natural width exceeds the room, caps `maxWidth` at the room (at most 384 screen px), and translates the bar 8 screen px inside the top-right corner. When it still overflows, or the block is shorter than the bar plus 8px, the bar goes just above, compact. It re-places on every render, on scroll (capture, in the iframe) and on resize of the bar or the block. Only the selected `BlockOverlay`'s bar renders content and `data-block-bar` (Phase 2 log).
- **Measured at 1440×900, desktop zoom ≈0.6:** the labelled bar is 328 screen px (drag 36, crumbs 128, actions 164). A half-width photo has 280px of room, so it gets icons only. A Section gets labels on desktop and is compact in Phone view. A one-line Text is too short, so its bar sits above it.
- **Puck's own `actions` div** keeps an invisible 16×36 iframe-px hit box above the selected block's top-right corner. Clicks there select nothing.
- **Puck's `ActionBar` parts take few props.** `ActionBar.Action` spreads `aria-*` onto its `<button title={label}>` (with `overflow: hidden`, so it can shrink), but its types refuse `style`, and it overwrites `className`. `ActionBar.Group` and `ActionBar.Label` take no props. Style them from our own elements (`[&>button]:…`, `group-data-compact:`).
- **The canvas is an iframe.** The bar renders in the iframe's document, and the e2e helpers reach it through `editor.canvas`. Rich text is edited in the settings panel, not on the canvas.
- **e2e:** bar tests are in the "action bar" describe (seed `bar`). Module-scope helpers: `box`, `overlaps`, `inCorner`, `labelShown` (text vs icon-only) and `whole` (untruncated). `editor.breadcrumb` reads the crumbs, and `editor.actionBar` reads the whole bar. `editor.selected` is the settings panel's `h2`. A wider bar above a short block breaks the "rich text" tests' clicks on the Text above, so run the whole `bun run test:editor` after bar changes.
- **NixOS:** `bun run verify`, `bun run test:editor` and the dev scripts need `LD_LIBRARY_PATH=/nix/store/1xw5xccqqh1xw3mvd70hyil6x418wxcm-gcc-14.3.0-lib/lib` (sharp). A Playwright script outside the repo auto-installs a newer Playwright with no browser, so pass `executablePath: ~/.cache/ms-playwright/chromium-1247/chrome-linux64/chrome`. Never `pkill -f "start:server"` from a shell: the pattern matches that shell's own command line.
- **Task 3 method (from #80, #87 and #98).** A cold agent with the `e2e-test` skill gets owner wording and no UI hints: "Put two photos of the salon side by side. The photos are in <folder>." It must not read the source, the docs or the tests. Seed a published "Home" page (slug `home`) with Sections "Welcome", "About us" (a long paragraph) and "Find us" through the API with a scratch script that sends `origin: http://localhost:3000` and the session cookie. Draw 2–3 photos in Chromium (landscape and portrait, one over 2 MB). Delete seeded orgs with `POST /api/auth/organization/delete` as the owner. The last four runs all scored 4 (Phase 3 log).
