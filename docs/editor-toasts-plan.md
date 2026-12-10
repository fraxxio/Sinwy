# Editor toasts plan

In the page editor, toasts open top-right, over the settings panel's toolbar: after a delete, the toast hides "Select parent block" for 10 seconds, and "Changes published" covers Move up and Move down. This plan moves editor toasts to the bottom of the canvas so no editor control is covered. Toasts everywhere else stay where they are. Issue: [#99](https://github.com/fraxxio/Sinwy/issues/99).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [editor-toasts-log.md](editor-toasts-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Editor toasts at the bottom of the canvas | – | done | `feat(web): open the page editor's toasts at the bottom of the canvas` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Editor toasts open at the bottom of the canvas.** They are centred in the middle column, between the Blocks and Block settings panels, and stack upward. They never cover either side panel or the header. Only the bottom of the page preview is covered, and the preview scrolls.
- **Only the editor changes.** On every other screen, toasts stay top-right, under `--toast-top`.

### Defaults (not yet confirmed; change only if asked)

1. In the editor, toasts slide in from below and swipe away downward or sideways. Elsewhere they keep today's top-right motion (slide in from above, swipe up or right).
2. The toast sits 1.5rem above the canvas's bottom edge, matching the canvas's `p-6` padding. Its width is at most `max-w-sm` and never wider than the canvas column minus that padding on both sides.
3. Upload errors are out of scope. They already show inline under the image field (`image-field.tsx`, `role="alert"` with Retry) and never open a toast.

## Standing notes

Verified facts and gotchas for later work. Each phase prunes this list when it finishes.

- **Placement switch.** `styles.css` defines `@custom-variant bottom-toasts` (`:root:has([data-slot="page-editor"]) &`) and, in the editor rule, `--editor-blocks-w`, `--editor-settings-w`, `--toast-bottom`, `--toast-left`, `--toast-right`. `toast.tsx` flips the stack with a `--dir` sign (`1` top, `-1` bottom); `swipeDirection` is `["up", "down", "right"]` everywhere. See the Phase 1 log.
- **E2E seeds are sized to the plan's page limit.** Each describe in `editor.e2e.ts` has its own seeded Professional org (`e2e/global-setup.ts`, `e2e/stack.ts`); adding page-creating tests to a full describe fails later tests with "You've used every page your plan includes". The toast tests live in `toast placement` with seed `toasts`.
- **NixOS.** The backend, `bun run verify` and `bun run test:editor` need `export LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` (README, AI Agents).
