# Issue 120 log

Finished phases for [issue-120-plan.md](issue-120-plan.md).

---

## Phase 1: Original Photos row — flex layout + height field

**Goal:** A Photos row whose shape is Original renders photos side-by-side at a fixed, owner-chosen height with each photo's width from its natural aspect ratio; Square/Wide rows keep the existing grid layout unchanged.

**Files:**

- `Sinwy.Shared/types/page/blocks/blocks.ts` — Photos block definition; add `height` and `rowShape` fields.
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx` — `Photos` and `Image` renderers; add `PhotosRowCtx`, `PHOTO_ROW_FLEX`, `PHOTO_HEIGHTS`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/photo-row.ts` — `replace` accepts optional `rowShape`.
- `Sinwy.WebFrontend/src/modules/org-dashboard/components/page-editor/editor-fields.tsx` — `ShapeField.choose`; pass `aspect` as `rowShape` to `row.replace`.
- `Sinwy.WebFrontend/src/shared/tests/puck-config.test.ts` — updated to allow hidden custom fields (no registered UI) to be absent from Puck's field list.

### Log (2026-12-20, `feat(web): Original Photos row flex layout and height control`)

- Shipped: `height` (Compact/Regular/Tall radio) and hidden `rowShape` fields on Photos block; `PhotosRowCtx` provider/consumer for flex vs grid layout in Image renderer; `replace` extended with optional `rowShape`; `ShapeField` syncs `rowShape` atomically with photo aspects.
- Differs from plan: none — implemented exactly as specified.
- Checked in the running app: not checked in browser (e2e verify step deferred to runner); `bun run verify` exits 0 with 458 web tests passing.
