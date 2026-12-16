# Issue 131 — Log

Plan: [issue-131-plan.md](issue-131-plan.md)

---

## Phase 1: Reword empty-state strings

**Goal:** The Services page empty state shows the owner-approved copy.

**Files:**
- `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.services.index.tsx` — lines 83–93, the `<EmptyState>` call.

**Steps:**
- Change `description` for the `canWrite` branch from `"Add the services you offer so customers can book them."` to `"Services let customers discover what you offer and book appointments — add your first one to get started."`.
- Leave the title (`"No services yet"`), the viewer description, and the CTA button label (`"Create your first service"`) exactly as they are.

**Tests that matter:**
- No money, auth, or data-deletion paths are involved; this is a pure copy change.

**Done when:**
- The file contains the new description string and nothing else in the empty state has changed.
- `bun run verify` exits 0.

**Verify:** Open the Services page while logged in as an org owner with no services created. The empty state should show title "No services yet", description "Services let customers discover what you offer and book appointments — add your first one to get started.", and button "Create your first service". Log in as a viewer (no write access) and confirm the description still reads "Once an owner or admin adds services, they show up here." and no button is shown.

### Log (2026-12-16, `feat(web): reword Services page empty-state description for owners`)
- Shipped: single-line copy change in `_shell.services.index.tsx` line 88 — owner/admin description updated to the approved option 2B text.
- Differs from plan: none.
- Checked in the running app: owner empty state shows correct title, new description, and CTA button; staff/viewer empty state shows viewer description with no button — both verified via e2e browser test.
