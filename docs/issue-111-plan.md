# Issue 111 — Alt-text warning and decorative checkbox for Image blocks

The page builder never warns about missing image descriptions before publishing. This adds a "Has no description" warning to the publish check for Image blocks, and a "This photo is decorative" checkbox in the editor sidebar so owners can suppress the warning for intentionally undescribed photos.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-111-log.md](issue-111-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Alt-text warning and decorative field | – | done | feat(shared, web): alt-text warning and decorative checkbox for Image blocks |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Decorative placement: editor sidebar checkbox (1A).** A new `decorative: CustomField<"decorative", boolean>` on the Image block. The publish check skips the alt warning when that prop is `true`. Hero blocks hardcode `alt=""` and are out of scope.
- **Same publish dialog (2A).** The new problem string "Has no description" appears in `PublishIssuesDialog` alongside existing warnings. No separate accessibility dialog step.

### Defaults (not yet confirmed; change only if asked)

1. The `alt` field label is shortened from "Description (for screen readers)" to "Description" so the auto-generated problem string reads "Has no description" rather than "Has no description (for screen readers)". The editor sidebar still shows the existing hint: "Describe the photo for people who can't see it."
2. The decorative checkbox renders inside a `CustomFieldUi` (the same pattern as `serviceIds`). It is hidden when no photo is set, using `usePuck` to read `src`.

## Standing notes

- Phase 1 shipped. The `alt` guard in `publish-checks.ts` skips the alt warning when `src` is falsy (no photo set) OR when `decorative` is `true` — this keeps "Has no description" from appearing alongside "Has no photo" on empty Image blocks.
- The puck-config unit test (`src/shared/tests/puck-config.test.ts`) must register every custom field kind used by BLOCKS; `decorative` was added alongside `serviceIds` there.

---

Finished phases and their logs are in [issue-111-log.md](issue-111-log.md).
