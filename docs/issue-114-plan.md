# Issue 114: Block bar covers adjacent content — plan

The page-editor's block action bar can land on the content of a neighbouring block. Two root causes in `useCornerPlacement` (`BlockChrome.tsx`): the `fits` check is too lenient (bar covers up to 100 % of the selected block before moving above), and when the bar moves above there is no guard against the sibling above it.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-114-log.md](issue-114-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Fix bar placement in `useCornerPlacement` | – | done | fix(web): block bar no longer covers adjacent blocks in page editor |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Coverage threshold (1A).** Bar stays inside the selected block only when `bar_height ≤ block_height / 2`. A 36 px bar needs a block ≥ 72 px; short headings always move above.
- **Sibling guard (2A).** When the bar moves above, clamp its top to `block.previousElementSibling.getBoundingClientRect().bottom` so it floats in the gap rather than covering the sibling. If there is no previous sibling (first block in its zone), fall back to `box.top − inset − height`, clamped to 0.

### Defaults (not yet confirmed; change only if asked)

1. No other layout logic changes — only the two conditions above.

## Standing notes

- Phase 1 shipped. All phases done. See [issue-114-log.md](issue-114-log.md) for the full log.
- Phone headings render at 32–36 px; bar height is ~36 px on Phone and ~76 px on Desktop. The `fits` threshold (bar ≤ block / 2) means 36 px bar needs a 72 px block to stay inside — so Phone headings always trigger the above-placement path.
- Desktop bar (~76 px) is taller than the headings; it stays inside the block (pre-existing Desktop behaviour, not changed by this fix).

