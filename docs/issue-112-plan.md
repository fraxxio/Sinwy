# Issue #112 plan — block bar overflow menu

Replace the two separate "Duplicate"/"Delete" action buttons in the page editor's block bar with a single overflow (•••) menu. This eliminates breadcrumb-and-button overlap on narrow blocks (photos in a 3-photo row at 1440px) while giving photo slots context-aware action labels.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-112-log.md](issue-112-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Overflow menu for block bar actions | – | done | feat(web): replace block bar duplicate/delete buttons with overflow menu |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Bar layout on narrow blocks.** Replace the two Duplicate/Delete buttons with a single •••/kebab overflow button at all block widths — not only in compact mode. The breadcrumb keeps most of the bar's width and never overlaps the single button.
- **Photo slot action labels.** When the selected block is an Image inside a Photos row, the overflow menu items read "Duplicate photo" and "Delete photo". All other block types use "Duplicate" and "Delete".

## Standing notes

All phases complete; no standing notes remain.
