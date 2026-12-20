# Issue 113 plan

Fix two visual ambiguities when a Photos block or one of its photos is selected in the page editor: the action bar overlaps a photo when the whole block is selected, and the settings panel heading does not number the selected photo.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-113-log.md](issue-113-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Bar above Photos + numbered panel heading | – | done | feat(web): fix Photos bar placement and photo panel heading in page editor |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Bar placement for a selected Photos block.** Move the bar above the Photos block's top edge (outside the grid), not inside the top-right corner where it overlaps a photo.
- **Settings panel heading for a selected photo inside Photos.** Show "Photo 1" / "Photo 2" in the h2 heading when a photo inside a Photos block is selected, matching the bar's breadcrumb.

## Standing notes

_No active phases remain._

