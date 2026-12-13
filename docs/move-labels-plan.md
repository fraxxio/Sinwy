# Move labels plan

The settings panel's Move buttons say what they move and match the direction the owner sees (issue #102, found in #87's task 3 rerun). Today a photo in a Photos row shows "Move up" / "Move down", though the row is side by side, and nothing says whether the photo or the whole Photos block moves. Done when a cold agent can say what each move button will do before clicking it.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [move-labels-log.md](move-labels-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Move buttons name what moves and follow the preview | – | done | `feat(web): name what each move button moves and follow the preview's direction` |
| 2 | Alt+← / Alt+→ move side-by-side photos | 1 | done | `feat(web): move a side-by-side photo with Alt+← and Alt+→` |
| 3 | Usability rerun and cleanup (research) | 2 | done | `docs: rerun the move labels usability task and close the move labels plan` |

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

The plan is closed: every phase is done. Follow-ups from Phase 3's rerun are #123 (Columns naming and the "in column" wording), #124 (Undo after publish) and #125 (move shortcuts not shown), plus comments on #112 (bar crumbs over its icons) and #114 (the bar covers the block above a short Heading); see the log, Phase 3.
