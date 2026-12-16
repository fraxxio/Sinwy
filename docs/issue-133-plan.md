# Issue 133 plan

Update the Pages empty-state description to match the value-first style chosen for the Services empty state (issue #131).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-133-log.md](issue-133-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Update Pages empty-state description | – | done | feat(web): update Pages empty-state description to match Services pattern |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Owner description (option B).** The description shown to owners and admins when there are no pages is: "Pages give your organization a public presence online — create your first one to get started." This matches the Services pattern (noun + value clause + call-to-action).
- **Other text unchanged.** Title ("No pages yet"), button label ("Create your first page"), and viewer line ("Once an owner or admin adds pages, they show up here.") are all kept as-is.

### Defaults (not yet confirmed; change only if asked)

1. No other copy or layout changes in the Pages route.

## Standing notes

- The only file touched is `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.index.tsx`.
- The description lives at line 91 of that file, inside the `EmptyState` component's `description` prop, under the `canWrite` branch.
- The viewer-facing branch ("Once an owner or admin adds pages…") is not changed.

