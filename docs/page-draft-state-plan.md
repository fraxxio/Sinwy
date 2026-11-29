# Page draft state plan

Issue #85. Once an owner leaves the editor, the page detail screen and the pages list should say "Changes not live yet" when a published page has a draft customers don't see. Today both say "Published", and the only clue is a sentence in the Publishing card. On the detail page the state also moves into the header, with Publish changes and Discard changes beside it, so the owner can act without scrolling or opening the editor.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-draft-state-log.md](page-draft-state-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Pages list reports unpublished changes | – | done | `feat(backend, shared): report unpublished changes on every item of the pages list` |
| 2 | "Changes not live yet" in the list and the detail header | 1 | todo | |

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

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- `hasUnpublishedChanges` is now on `PageListItemDto`, so the list items and `PageDetailDto` both carry it. It is always `false` for a page that isn't published, but can be `true` with `live: false` (published over the limit), which is where default 1 applies (log, phase 1).
- The list cache stays fresh after editing: every editor autosave, publish and discard calls `storePage` (`lib/page-queries.ts:139`), which invalidates `pageKeys.list`. No cache work is needed.
- `pageState` (`lib/pages.ts:39`) is used in `PagesTable.tsx` (badge, and the View link on `state === "live"`), `PagePublishing.tsx` (badge, and the public link on `state === "live"`), `PageUsage.tsx:53` (`=== "not-live"`) and in `editorPageState`. A page with a draft is still served publicly, so every `=== "live"` check must also accept the new state.
- `PageHeader` (`Sinwy.WebFrontend/src/shared/components/PageHeader.tsx`) takes `title: string` and one `action` node. It has no slot for a badge beside the title.
- The e2e seed doesn't create pages. Verify flows create and publish a page through the UI.

---

## Phase 2: "Changes not live yet" in the list and the detail header

**Goal:** an owner who leaves the editor with an unpublished change sees "Changes not live yet" in the pages list and in the detail page header, and can publish or discard from the header.

**Files:**
- `Sinwy.Shared/types/page/Page.ts`: `PageListItemDto.hasUnpublishedChanges` (read only; the API side is done).
- `Sinwy.WebFrontend/src/modules/org-dashboard/lib/pages.ts`: `PageState`, `pageState`, `PAGE_STATE_LABELS`, `editorPageState`, `EDITOR_PAGE_STATE_LABELS` (:37-66).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/pages/PagesTable.tsx`: `STATE_BADGES`, the badge cell, and the View link condition.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/pages/PagePublishing.tsx`: the `write` mutation, `checkThenPublish`, `confirmingDiscard`, `PublishIssuesDialog` and the discard `AlertDialog`; the badge in `action`; the buttons (:165-186); the sentence (:190-195); the public link (`state === "live"`, :197).
- `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.$id.index.tsx`: `PageHeader` and the `action` slot.
- `Sinwy.WebFrontend/src/shared/components/PageHeader.tsx`: add an optional node rendered beside the title, for example a `badge` prop.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/pages/PageUsage.tsx:53`: `"not-live"` check (it should still work; confirm).
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/PublishControls.tsx`: `STATE_BADGES` and `usePageState` use `editorPageState`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/tests/pages.test.ts`: the `editorPageState` test (:38).

**Steps:**
- `pageState` gains `"changed"` (published, live and `hasUnpublishedChanges`), labelled "Changes not live yet". `editorPageState` becomes `pageState` plus the editor's own `unsaved` flag, so both share one rule. The editor's labels ("Live", "Draft, not public") stay as they are.
- Every `state === "live"` check that means "served publicly" also accepts `"changed"`. That covers the View link in the list and the public link in the Publishing card.
- Move the publish, discard and unpublish writes out of `PagePublishing` into one hook that the detail route calls once. The hook owns the mutation, the publish-issues check and dialog, and the discard confirmation. The header buttons and the card's Published switch both drive it. There is one mutation and one copy of each dialog, so `isPending` disables the switch and both buttons together.
- The header shows the badge beside the title for everyone. For writers, Discard changes (ghost) and Publish changes (outline) come before Delete while `published && hasUnpublishedChanges`. The header must wrap cleanly at narrow widths.
- In the Publishing card, the badge uses the new state and wording, its buttons go, and the "aren't public yet" sentence goes. The switch, the published time, the public link and the over-limit alert stay.
- The not-live badge in the editor and its link to `#publishing` keep working.

**Tests that matter:**
- `pageState`: draft → draft; published live with no changes → live; published live with changes → changed; published not live with changes → not-live.
- `editorPageState`: the existing cases still hold, now built on `pageState`.

**Done when:**
- In the list and the detail header, a published page with a draft shows "Changes not live yet", and a page with no draft shows "Published". Publish changes and Discard changes in the header work, with the same issue check and confirmation as before. `bun run verify` exits 0.

**Verify:** Seed an owner of an active organization (any plan). Everything is real, with no Polar or email.
1. Create a page with a Text block, then publish it from the editor. The list and the detail header say "Published", and the header has no Publish changes or Discard changes buttons.
2. Open the editor, change the text, wait for the save, then leave through the back link. The list row says "Changes not live yet" and its View link is still there. The detail header shows the same badge with Discard changes and Publish changes; the Publishing card badge matches; the "aren't public yet" sentence is gone. In the DB, the page's latest `page_content` row differs from the one at `page.published_version_id`.
3. Click Publish changes in the header. A "Changes published" toast appears, and the header, card and list all say "Published". `page.published_version_id` now points at the latest version, and the public URL shows the new text.
4. Edit again, leave, and click Discard changes in the header, then confirm. A "Changes discarded" toast appears and the state is "Published" everywhere. The public page still shows step 3's text, and a new `page_content` row is pinned.
5. Log in as a staff member of the same organization with a draft pending. They see "Changes not live yet" on the list and in the header, with no buttons.
6. Check the console for errors once the flow is done.

Final step: once the plan, log and docs are written, stop the dev servers this plan's work started (unless the user asked to keep them running) and delete the temporary artifacts it made, such as screenshots, `.playwright-cli` page and console files, and probe scripts.
