# Editor toasts log

Finished phases of [editor-toasts-plan.md](editor-toasts-plan.md), each with its spec and log entry.

## Phase 1: Editor toasts at the bottom of the canvas

**Goal:** In the page editor, every toast opens at the bottom of the canvas and covers no button in the header or in either side panel. Toasts on other screens are unchanged.

**Files:**
- `Sinwy.WebFrontend/src/shared/components/ui/toast.tsx`: `ToastViewport`, `Toast` (classes and `swipeDirection`), `Toaster`.
- `Sinwy.WebFrontend/src/styles.css`: the `:root:has([data-slot="page-editor"])` rule near line 143, and `--toast-top` / `--page-edge` in `:root` near line 39.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/EditorLayout.tsx`: `LeftPanel` (`w-72`), `RightPanel` (`w-80`), the `data-slot="page-editor"` root.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/EditorCanvas.tsx`: the canvas column (`flex-1 p-6`). Read it only; it shouldn't need changes.
- `Sinwy.WebFrontend/e2e/editor-fixtures.ts` (`editorFor`) and `Sinwy.WebFrontend/e2e/editor.e2e.ts` for the new tests.

**Steps:**
- Keep one `Toaster`. Switch placement for the editor with CSS keyed on `:root:has([data-slot="page-editor"])`, the pattern `styles.css` already uses. A Tailwind custom variant, for example `@custom-variant` in `styles.css`, lets `toast.tsx` write the bottom-anchored classes next to the top-anchored ones. `src/shared/` must not import from `src/modules/`, so `toast.tsx` must not know about the editor beyond that selector or variant.
- Viewport in the editor: `fixed`, bottom-anchored 1.5rem above the window's bottom edge, horizontally centred within the canvas column. Use left and right insets equal to the panel widths plus the canvas padding, with `mx-auto max-w-sm`. Define the panel widths once (see Standing notes) and use them in `EditorLayout.tsx` as well.
- Toast in the editor: the inverted stack from the Standing notes. The collapsed stack peeks upward, the expanded stack grows upward, toasts enter from below, and a swipe down or sideways dismisses them. The `swipeDirection` prop can't read CSS, so `Toast` takes a direction that covers both placements (for example `["down", "up", "right"]`), or `ToastList` picks it. Choose whichever keeps `toast.tsx` simplest, and say which in the log.
- Remove `--toast-top: 4.5rem` from the editor rule; it no longer applies there. Leave the global `--toast-top: 2rem` and the top-right placement untouched.
- No change to any `toast.add` call, timeout, or the delete toast's Undo behaviour.

**Tests that matter:**
- E2E, `deleting`: delete a Photo inside a Section, so the toast is showing. Select `intro-photo` again on the canvas and click "Select parent block" in the settings panel while the toast is still visible. The Section is selected, and the toast's bounding box doesn't intersect `editor.settings`, `editor.drawer` or the header. Clicking "Select parent block" doesn't close the toast, because it changes no page data.
- E2E, `publishing`: publish, and while "Changes published" or "Page published" shows, with a nested block selected, Move up and Move down in the settings panel are visible and clickable, and the toast doesn't intersect the panel.
- E2E: two toasts at once (a delete toast, then a publish) stack upward inside the canvas column. Neither crosses into a panel or below the window.
- E2E: outside the editor, the "Page saved" toast on the page details form still opens top-right. This one assertion guards the global placement.
- The existing `deleting` tests still pass unchanged. They find the toast by `data-slot` and text, not position.

**Done when:**
- With any editor toast showing, every button in the header and in the Block settings panel can be seen and clicked (the issue's "Done when").
- Toasts on non-editor screens look and move as before.
- `bun run verify` and `bun run test:editor` exit 0.
- Issue #99's scope boxes are addressed. Upload errors are noted as inline-only (Default 3).

**Verify:** Seed a Professional org owner with one page whose Section holds a Photo. The `clickPage()` shape from the e2e suite works. Log in and open the page in the editor at a 1280×800 window.
1. Select the Photo and click Delete in the settings panel. The "Deleted Photo…" toast appears centred at the bottom of the canvas, with neither side panel covered.
2. While it shows, select another nested block and click "Select parent block". The parent is selected and the toast stays.
3. Click Publish. "Page published" stacks above the delete toast at the bottom of the canvas. Move up and Move down in the settings panel stay uncovered and work.
4. Simulate a failed save by making the autosave request fail (route interception in Playwright, since a server outage is simulated). The "Not saved" toast opens at the bottom of the canvas.
5. Leave the editor for the page's details screen, edit a detail and save. "Page saved" opens top-right as before.

No DB rows, emails or Polar calls change beyond the page's own publish row from step 3.

Last step, after the log and docs are written: stop any dev server started for this work unless the user asked to keep it running, and delete screenshots, browser console logs and probe scripts made along the way.

### Log (2026-12-10, `feat(web): open the page editor's toasts at the bottom of the canvas`)
- Shipped: `@custom-variant bottom-toasts` in `styles.css`, keyed on `:root:has([data-slot="page-editor"])`, plus editor-rule variables `--editor-blocks-w` (18rem) and `--editor-settings-w` (20rem). `EditorLayout`'s panels now read those, and the viewport's `--toast-left`/`--toast-right` are built from them plus `--toast-bottom` (1.5rem, the canvas's `p-6`). The editor's `--toast-top: 4.5rem` is gone. In `toast.tsx` the viewport gets bottom-anchored `bottom-toasts:` insets with `mx-auto w-auto max-w-sm`. The toast keeps one set of stack expressions, multiplied by a `--dir` sign (`1`, or `-1` under `bottom-toasts:`) for the collapsed peek, the expanded offset, the enter and the unswiped exit; only `bottom-0`, `origin-bottom` and the hover gap's `after:top-full` are extra. No `toast.add` call changed.
- E2E: in `deleting`, the toast sits centred over the canvas and Select parent block works beside it without closing it. A new `toast placement` describe (seed `toasts`, added to `e2e/global-setup.ts` and `e2e/stack.ts`) covers Move up and Move down working with "Page published" showing, a delete toast and a publish toast stacking upward (collapsed and hovered) inside the canvas column, and "Page saved" on the details page still opening top-right. With the old CSS the three editor tests fail and the top-right guard passes. Fixture `editorFor` gained `toast(text)`.
- Differs from plan: (1) `swipeDirection` is `["up", "down", "right"]` on every toast, not picked by placement, which kept `toast.tsx` free of any JS placement check. As a result a downward swipe now also dismisses top-right toasts outside the editor (Default 1 said "swipe up or right" there). Their position and entry motion are unchanged. (2) The new publish-side tests are in their own describe, not `publishing`: they each create a page, and `thirdPro`'s page limit then failed three later `publishing` tests.
- Checked in the running app (1280×800, subagent with `e2e-test`): all five Verify steps passed. The delete toast was centred at the canvas centre (616.5px), 136.5px clear of each panel and 24px above the bottom. Select parent kept it. "Page published" stacked in front, with the delete toast peeking 12px above it, and above it with a 12px gap when hovered. Move up and Move down worked. "Not saved" (autosave PUT aborted by route interception) opened in the same spot. "Page saved" opened at 2rem top and right on the details page. The only console errors were the PUTs it aborted on purpose, and the server logs were clean. Not checked: touch swipe gestures.
