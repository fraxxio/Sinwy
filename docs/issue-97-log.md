# Issue 97 log

Plan: [issue-97-plan.md](issue-97-plan.md)

---

## Phase 1: Backend — add nav pages to StorefrontDto

**Goal:** `GET /api/public/organizations/:slug` returns a `pages` array with `{ title, slug }` for each served published page, so the frontend header can build nav links without an extra round-trip.

**Files:**
- `Sinwy.Shared/types/booking/Storefront.ts` — add `StorefrontNavPageDto` type; add `pages: StorefrontNavPageDto[]` to `StorefrontDto`
- `Sinwy.Backend/modules/pages/repository.ts` — add `findPublishedNavPages(organizationId, limit)` selecting `{ title, slug }`, ordered by `asc(page.createdAt), asc(page.id)`, limited to `limit`, filtered by `status = 'published'`
- `Sinwy.Backend/modules/pages/service.ts` — add `listStorefrontNavPages(organizationId, plan)` calling `findPublishedNavPages(organizationId, limitsFor(plan).pages)`
- `Sinwy.Backend/modules/pages/index.ts` — export `listStorefrontNavPages`
- `Sinwy.Backend/modules/bookings/service.ts` — update `getStorefront`: call `findPublicOrganizationPlan(organization.slug)` to get the plan, then call `listStorefrontNavPages`; include `pages` in the returned `StorefrontDto`
- `Sinwy.Backend/modules/bookings/tests/storefront.test.ts` — add a test: active org with one published page → storefront response includes `pages` with that page's title and slug; inactive/unknown org → 404 (no regression)

**Steps:**
- `StorefrontNavPageDto` is `{ title: string; slug: string }` — add it to `Storefront.ts` above `StorefrontDto`.
- `findPublishedNavPages` is a new exported function in `repository.ts`. Reuse the column imports already present (`page.title`, `page.slug`, `page.createdAt`, `page.id`, `page.organizationId`, `page.status`). Guard against `limit <= 0` (return `[]`) the same way `findServedPageIds` does.
- In `getStorefront`, call `findPublicOrganizationPlan(organization.slug)` and use its `.plan` to call `listStorefrontNavPages`. If `findPublicOrganizationPlan` returns null (shouldn't happen since `findPublicOrganization` already passed), fall back to `[]`.
- Import `findPublicOrganizationPlan` from `@organizationsModule` (already imported in `bookings/service.ts` via the same module).

**Tests that matter:**
- Storefront response includes `pages: []` when org has no published pages.
- Storefront response includes served pages when org has published pages within the plan limit.
- Pages over the plan limit do not appear.

**Done when:**
- `GET /api/public/organizations/:slug` response has a `pages` field (may be empty).
- `bun run verify` exits 0.

**Verify:** None — no user-visible flow yet; covered by the new backend test.

### Log (2026-12-20, `feat(backend, web): show salon's own header and footer on storefront routes`)
- Shipped: `StorefrontNavPageDto` added to shared types; `findPublishedNavPages` in pages repository; `listStorefrontNavPages` in pages service (exported via index); `getStorefront` updated to call `findPublicOrganizationPlan` + `listStorefrontNavPages` in parallel with `listPublicServices`; three new tests in `storefront.test.ts`.
- Differs from plan: `findPublishedNavPages` is not `async` (Biome lint rejected unnecessary async); plan said to test "inactive/unknown org → 404 (no regression)" but those pre-existing tests already cover it — the new tests cover empty pages, served pages within plan limit, and pages over the plan limit.
- Checked in the running app: covered by backend tests only (no user-visible flow in this phase).

---

## Phase 2: Frontend — storefront shell

**Goal:** Storefront pages show the salon's own header (logo → booking link, page nav links, "Book now" button) and a one-line "Powered by Sinwy" footer; Sinwy's marketing header and footer no longer appear on these routes.

**Files:**
- `Sinwy.WebFrontend/src/modules/storefront/routes/route.tsx` — add `staticData: { appShell: true }` and a loader that calls `context.queryClient.ensureQueryData(storefrontQuery(params.organizationSlug))`; update `StorefrontLayout` to render the full shell
- Create `Sinwy.WebFrontend/src/modules/storefront/components/StorefrontHeader.tsx` — org logo linking to booking page (left); page nav links + "Book now" button (right)
- Create `Sinwy.WebFrontend/src/modules/storefront/components/StorefrontFooter.tsx` — Sinwy logo + "Powered by Sinwy" text, no nav links

**Steps:**
- `route.tsx` loader: call `context.queryClient.ensureQueryData(storefrontQuery(params.organizationSlug))` — no `notFound()` throw; child routes handle their own 404. Add `staticData: { appShell: true }`.
- `StorefrontLayout` renders:
  ```
  <div className="flex min-h-svh flex-col">
    <StorefrontHeader slug={params.organizationSlug} />
    <main className="page-wrap py-10 flex-1"><Outlet /></main>
    <StorefrontFooter />
  </div>
  ```
- `StorefrontHeader`: use `useSuspenseQuery(storefrontQuery(slug))`. If `data` is null, render nothing (the child route's not-found state takes over). When data is present: left side is `<Link to="/$organizationSlug/book" params={...}>` wrapping the org logo `<img>` (only when `organization.logo` is set) — if no logo, render nothing on the left. Right side: each `pages` entry as a `<Link to="/$organizationSlug/$pageSlug">` nav link, then a "Book now" `<Button>` as `<Link to="/$organizationSlug/book">`. Wrap in a `<header>` with the same sticky/backdrop styles as the marketing header (`sticky top-0 z-50 border-b bg-(--header-bg) backdrop-blur-lg`). Use `page-wrap` for horizontal padding. Add `brandAttributes(organization.branding)` to the root element so the salon's brand colours apply.
- `StorefrontFooter`: a `<footer>` with one line — `<Link to="/">` wrapping `<SinwyLogo>`, then the text "Powered by Sinwy". Match the existing footer's border-top and padding patterns. No nav links, no copyright year.
- Import `SinwyLogo` from `#/shared/components/SinwyLogo`.
- The marketing `Header` and `Footer` components are not changed.

**Tests that matter:**
- Sinwy marketing header does not appear on `/$organizationSlug/book` or `/$organizationSlug/$pageSlug`.
- "Powered by Sinwy" footer appears and links to `/`.
- Org logo links to `/$organizationSlug/book`.
- "Book now" button is present and navigates to the booking page.
- When the org has no logo, the header still renders without crashing.
- Existing in-page org identity block on `book.tsx` is not changed.

**Done when:**
- Visiting a storefront URL shows the salon's own chrome, not Sinwy's marketing header/footer.
- `bun run verify` exits 0.

**Verify:** Seed scenario: use the default seeded org that has an active booking page. Navigate to `/$organizationSlug/book` in a browser. Confirm: Sinwy marketing header is gone; org logo appears top-left linking to the booking page; "Book now" is in the header nav; "Powered by Sinwy" appears at the bottom linking to `/`. Navigate to a published page at `/$organizationSlug/$pageSlug` if one exists and confirm the same chrome. The in-page h1 (org name) on the booking page should still be present. No browser console errors.

### Log (2026-12-20, `feat(backend, web): show salon's own header and footer on storefront routes`)
- Shipped: `route.tsx` updated with `staticData: { appShell: true }`, loader, and layout using `useSuspenseQuery` for branding; `StorefrontHeader` with logo (conditional), page nav links (hidden on mobile), "Book now" button via Base UI `render` prop pattern; `StorefrontFooter` with Sinwy logo + "Powered by Sinwy".
- Differs from plan: `Button` uses `nativeButton={false} render={<Link />}` (Base UI pattern used throughout the codebase) instead of `asChild` (Radix/shadcn pattern not used here); `brandAttributes` is applied in `StorefrontLayout` via `useSuspenseQuery` rather than only in `StorefrontHeader`, so it covers the footer too.
- Checked in the running app: e2e agent confirmed — marketing header gone, "Book now" in header, "Powered by Sinwy" footer linking to `/`, in-page h1 present, no console errors. No published page existed in the seed org so `/$organizationSlug/$pageSlug` was not tested in the browser.
