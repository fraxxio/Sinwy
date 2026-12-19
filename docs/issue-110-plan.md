# Issue #110 plan

A screen reader announces the page editor's Add cards and the blocks on the canvas once, by name.

Finished phases and their logs are in [issue-110-log.md](issue-110-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Hide the duplicate Add button and name the canvas blocks | – | done | `fix(web): add accessible names to canvas blocks and deduplicate drawer Add button` |

## Decisions

- **Name of an uploaded photo (1A).** Its position ("Photo 1"), not its alt text.

## Standing notes

- Playwright's `getByRole` still counted the `inert` copy of the Add button, so it also has `aria-hidden`. `inert` stays, because `aria-hidden` alone leaves the button focusable.
- Puck sets `data-puck-component` on a new block after the labelling effect has run, so `CanvasAriaLabels` watches for it with a `MutationObserver`. The observer must not watch `childList` or rewrite unchanged names: that froze the page during a drag.
