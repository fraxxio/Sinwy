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

### Log (2026-11-29, `feat(web): show "Changes not live yet" on the pages list and in the page header, with publish and discard there`)
- Shipped: `pageState` has a `"changed"` state (published, live, `hasUnpublishedChanges`), labelled "Changes not live yet"; "not-live" still wins. `editorPageState` is `pageState` plus the editor's `unsaved` flag. The badge variants are one map, `PAGE_STATE_BADGES`, which the list, the Publishing card and the editor all use. `usePagePublishing` (`components/pages/use-page-publishing.tsx`) owns the one mutation, the publish-issues check and the discard confirmation, and returns their dialogs for the route to render once. The detail route calls it in a new `PageDetail` component, once the page has loaded. `PageHeader` has an optional `badge` beside the title. The detail header shows `PageStateBadge` to everyone and, for writers, `DraftActions` (Discard changes, Publish changes) before Delete. The Publishing card lost its two buttons and the "aren't public yet" sentence. New `pageState` test cases in `pages.test.ts`.
- Differs from plan: the "served publicly" checks (the list's View link and the card's public link) use `page.live` instead of `state === "live" || "changed"`, because `live` already means the public URL answers. `PageUsage`'s `=== "not-live"` check needed no change. `EditorPageState` was removed, since it is now the same as `PageState`.
- Checked in the running app (subagent e2e, org `seed-b6ae7d6c`): all six Verify steps passed. Publish in the editor shows "Published" with no header buttons. After an edit, the list (with its View link), header and card say "Changes not live yet", and the pin is behind the latest row. Publish changes in the header moves the pin and the public page. Discard changes pins a new row and leaves the public page alone. Staff see the badge but no buttons. No console or server errors. At 375px the header wraps into three rows (title and badge, the two draft buttons, Delete) with no overflow. Not checked: a page that is published over the limit and has a draft (default 1); it is covered by the unit test.
