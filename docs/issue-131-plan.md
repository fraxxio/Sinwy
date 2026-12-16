# Issue 131 — Reword the services page empty state

Rewrites the three text strings in the Services page empty state: title stays as "No services yet", the owner/admin description becomes the value-explaining option B, and the viewer description is left unchanged.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-131-log.md](issue-131-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Reword empty-state strings | – | done | feat(web): reword Services page empty-state description for owners |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Title.** Keep "No services yet" (option 1A).
- **Owner/admin description.** Use "Services let customers discover what you offer and book appointments — add your first one to get started." (option 2B).
- **Viewer description.** Leave as-is: "Once an owner or admin adds services, they show up here." (option 3A).

## Standing notes

- The empty state renders at `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.services.index.tsx` lines 83–93.
- Three strings live inside a single `<EmptyState>` call: `title`, the ternary `description`, and the CTA button label (unchanged).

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
