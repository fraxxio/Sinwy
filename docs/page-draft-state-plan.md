# Page draft state plan

Issue #85. Once an owner leaves the editor, the page detail screen and the pages list should say "Changes not live yet" when a published page has a draft customers don't see. Today both say "Published", and the only clue is a sentence in the Publishing card. On the detail page the state also moves into the header, with Publish changes and Discard changes beside it, so the owner can act without scrolling or opening the editor.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-draft-state-log.md](page-draft-state-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Pages list reports unpublished changes | – | done | `feat(backend, shared): report unpublished changes on every item of the pages list` |
| 2 | "Changes not live yet" in the list and the detail header | 1 | done | `feat(web): show "Changes not live yet" on the pages list and in the page header, with publish and discard there` |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **The detail page header holds the state.** The state badge goes in the page header next to the title. While a published page has a draft, Discard changes and Publish changes sit beside the badge, before Delete. The Publishing card's badge uses the same wording, and its own two buttons are removed so they don't appear twice.
- **The pages list shows only the badge.** A row with a draft says "Changes not live yet" and has no row actions. The title link leads to the detail page, where the buttons are.
- **"Published" stays for a page with no unpublished changes** (from the ticket).

### Defaults (not yet confirmed; change only if asked)

1. "Published, not live" (over the plan's limit) wins over "Changes not live yet", as it already does in the editor. The header buttons still show for such a page while it has a draft, under the same rule the card uses today (`status === "published" && hasUnpublishedChanges`).
2. The "changed" badge uses the editor's `outline` variant.
3. The sentence "The draft has changes that aren't public yet." is removed from the Publishing card because the badge now says it. "Published <time> ago." stays.
4. Staff (no `pages:write`) see the badge but not the buttons.

## Standing notes

None: every phase is done. The log has the detail.

---

Final step: once the plan, log and docs are written, stop the dev servers this plan's work started (unless the user asked to keep them running) and delete the temporary artifacts it made, such as screenshots, `.playwright-cli` page and console files, and probe scripts.
