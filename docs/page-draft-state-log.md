# Page draft state log

Finished phases of [page-draft-state-plan.md](page-draft-state-plan.md).

## Phase 1: Pages list reports unpublished changes

**Goal:** `GET …/pages` returns `hasUnpublishedChanges` on every item, under the same rule the detail endpoint uses.

**Files:**
- `Sinwy.Shared/types/page/Page.ts`: move `hasUnpublishedChanges` from `PageDetailDto` into `PageListItemDto`.
- `Sinwy.Backend/modules/pages/repository.ts`: `findPages` (:84), `findPinnedVersion` (:164); add the batch query next to them.
- `Sinwy.Backend/modules/pages/service.ts`: `toListItemDto` (:78), `toDetailDto` (:89-117), `listPages` (:128).
- `Sinwy.Backend/modules/pages/tests/pages.test.ts`: the list test (:667); publish/discard tests (:879-1047) show how drafts are set up.
- `docs/org-rules-map.md` (~:219): the pages rules.

**Steps:**
- Add one repository query that returns the ids of the organization's published pages whose pinned content differs from their latest content. It must be a single query for the whole list, not one per page; pages per organization are few, so a correlated subquery for the latest version is fine.
- `toListItemDto` takes the result as a `Set` alongside `served`. `listPages` loads it in the same `Promise.all`.
- `toDetailDto` keeps its own `findPinnedVersion` call, which it needs for `publishedVersion` anyway, and passes its computed flag through, so list and detail never disagree.
- In `org-rules-map.md`, add that the dashboard list and the detail page show a published page with unpublished changes as "Changes not live yet".

**Tests that matter:**
- In one list response: a draft page → false; a published page with no edits → false; published then edited → true; edited back to the published content → false; after discard → false; after unpublish → false.
- Another organization's draft doesn't affect this organization's flags.
- For the same page, the list's flag equals the detail's flag in each of those states.

**Done when:**
- The list items carry the flag, the tests above pass, and `bun run verify` exits 0.

**Verify:** None (no UI uses the flag until phase 2; the tests cover the API).

### Log (2026-11-29, `feat(backend, shared): report unpublished changes on every item of the pages list`)
- Shipped: `findChangedPageIds` (`Sinwy.Backend/modules/pages/repository.ts`) returns, in one query, the ids of the organization's published pages whose pinned content differs from the latest content (inner join on `published_version_id`, so a null pin gives `false`; a correlated subquery picks the latest version). `listPages` loads it in the same `Promise.all` as the served set. `hasUnpublishedChanges` moved from `PageDetailDto` into `PageListItemDto`. A new test in `pages.test.ts` walks one page through publish, edit, edit back, discard and unpublish next to a draft, a clean published page and another organization's changed page, and checks the list and detail flags agree at every step. `org-rules-map.md` says the list and detail page show such a page "Changes not live yet".
- Differs from plan: `toListItemDto` takes the flag as a boolean, not the `Set`: the list passes `changed.has(row.id)` and the detail passes its own `pinned?.matchesLatest === false`, which avoids building a one-item `Set` in the detail path. It still applies `status === "published"` itself, so both paths share that rule.
- Checked in the running app: nothing (Verify was None; the API is covered by the tests).
