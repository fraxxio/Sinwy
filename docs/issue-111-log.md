# Issue 111 — log

Plan: [issue-111-plan.md](issue-111-plan.md)

---

## Phase 1: Alt-text warning and decorative field

**Goal:** Publishing an Image block with a photo but no description shows "Has no description"; checking "This photo is decorative" in the editor sidebar suppresses the warning.

**Files:**
- `Sinwy.Shared/types/page/blocks/fields.ts` — add `field.decorative()` factory (after `serviceIds`, ~line 181). Follow the `serviceIds` pattern for `CustomField`.
- `Sinwy.Shared/types/page/blocks/blocks.ts` — Image block (~line 109): change `alt` label to "Description", add `required: true`; add `decorative: field.decorative({ label: "Decorative" })` after `alt`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/publish-checks.ts` — `publishIssues` inner loop (~line 102): add guard `if (name === "alt" && block.props["decorative"] === true) continue;` before the `problemWith` call.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/editor-fields.tsx` — add exported `decorativeField: CustomFieldUi` that renders a labeled `Checkbox`. Its `render` uses `usePuck` to read `src`; when `src` is empty, render nothing. Also update `PhotoDescriptionHint` to suppress when `decorative` is `true`: add `const isDecorative = usePuck(s => Boolean(s.selectedItem?.props["decorative"]));` and return `null` when true.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/editor-config.tsx` — `customFields` object (~line 84): add `decorative: decorativeField`.

**Steps:**
1. In `fields.ts`, add `field.decorative()`. It returns `CustomField<"decorative", boolean>` with `schema: z.boolean()` and `default: false`. The `meta(options)` helper only spreads `label` and `locked`; pass `{ label: options.label }`.
2. In `blocks.ts`, change the `alt` field on the `Image` block: set `label: "Description"` and add `required: true`. Add `decorative: field.decorative({ label: "Decorative" })` after `alt`.
3. In `publish-checks.ts`, in the `for (const [name, field] of ...)` loop inside `walk`, before `problemWith(...)`, add: `if (name === "alt" && block.props["decorative"] === true) continue;`
4. In `editor-fields.tsx`, add the `decorativeField` export at the bottom of the file. Use `usePuck` to conditionally render: if `src` is falsy, return nothing (no checkbox shown for an empty photo slot). The checkbox label: "This photo is decorative — no description needed". On change, call `onChange(newChecked)`. Update `PhotoDescriptionHint` to also hide when `isDecorative` is true.
5. In `editor-config.tsx`, import `decorativeField` from `./editor-fields` and add it to `customFields`.
6. Run `bun run verify` once and confirm the exit code is 0.

**Tests that matter:**
- `publishIssues` with an Image block that has `src` set, `alt` empty, and `decorative` absent or `false` → one issue with problem "Has no description".
- Same block with `decorative: true` → no issues for that block.
- Same block with `src` empty → "Has no photo" only (the existing check), no "Has no description" (alt warning only fires when src is set, because `alt` becomes required only with the new `required: true` flag — but `required` checks `value.trim()` and `alt` defaults to `""`, so this would fire for any Image with no alt even when src is also empty. Mitigation: in the guard, also check `block.props["src"]` is non-empty before warning about alt. Or accept that "Has no photo" and "Has no description" both appear; the owner can fix them in order).
- Existing `required` field checks are not broken (Heading, Button labels still warn).

**Done when:**
- `bun run verify` exits 0.
- Opening the page editor and clicking Publish on a page with an Image block that has a photo but no description shows "Has no description" in the dialog.
- Checking "This photo is decorative" in the editor sidebar and publishing suppresses that warning.

**Verify:** Seed scenario: an org with a draft page containing one Image block (Photo block). Log in as the org owner. In the page editor, add a photo to the Image block but leave the description empty. Click Publish — the PublishIssuesDialog should list "Has no description" for that block. Click Show to navigate to the block. Check the "This photo is decorative" checkbox in the sidebar. Click Publish again — the dialog should not appear and the page should publish. Polar is not involved. No emails. No DB rows change (the page content is autosaved).

### Log (2026-12-19, `feat(shared, web): alt-text warning and decorative checkbox for Image blocks`)

- Shipped: `field.decorative()` factory in `fields.ts`; Image block gets `alt` label "Description" with `required: true` and new `decorative` field; `publishIssues` skips the alt check when `src` is absent or `decorative` is true; `decorativeField` UI renders a checkbox (hidden when no photo); `PhotoDescriptionHint` also hides when decorative; registered in `editor-config.tsx`.
- Differs from plan: guard in `publish-checks.ts` also skips alt when `src` is empty (not just when `decorative` is true), to avoid "Has no description" appearing alongside "Has no photo" on empty Image blocks. The existing tests assumed Image blocks with no src produced no alt warning; this was the correct mitigation noted in the plan's Tests section. The puck-config test was updated to register `decorative` alongside `serviceIds`. EditorField used with `label=""` to satisfy the required prop while suppressing the visible heading for the checkbox (the checkbox carries its own inline label).
- Checked in the running app: not checked in the browser — verify step delegated to e2e-test skill by the runner.
