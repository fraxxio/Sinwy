# Issue 97 plan

Storefront routes (`/$organizationSlug/book`, `/$organizationSlug/$pageSlug`) currently render inside Sinwy's marketing header and footer because they don't opt out of the root `RouteShell`. This delivers the salon's own chrome: a logo-only nav bar with page links and a "Book now" CTA, plus a one-line "Powered by Sinwy" footer.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [issue-97-log.md](issue-97-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Backend: add nav pages to StorefrontDto | – | done | feat(backend, web): show salon's own header and footer on storefront routes |
| 2 | Frontend: storefront shell | 1 | done | feat(backend, web): show salon's own header and footer on storefront routes |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Storefront header (1B).** Logo-only on the left linking to the booking page; published page links + "Book now" button on the right. The booking page's existing in-page org identity block (name, tagline, city) is kept — do not remove it.
- **Storefront footer (2A).** One-line footer: Sinwy logo + "Powered by Sinwy" text. No marketing nav links. Replaces the full Sinwy footer on storefront routes.

### Defaults (not yet confirmed; change only if asked)

1. Nav pages follow the plan limit (same `servedPages` logic used in `getPublicPage`), so only pages that are publicly accessible appear in the header.
2. If the storefront data is null (org not found), the header renders nothing and child routes show their own not-found states.

## Standing notes

- `StorefrontNavPageDto` (`{ title, slug }`) and `StorefrontDto.pages` are now in `Sinwy.Shared/types/booking/Storefront.ts`, re-exported by `@sinwy/shared`.
- `getStorefront` calls `findPublicOrganizationPlan` (extra DB query) to resolve the plan limit, then `listStorefrontNavPages` and `listPublicServices` in parallel. See log Phase 1 entry for detail.
- `Button` in this codebase uses `@base-ui/react/button` — to render as a link use `nativeButton={false} render={<Link />}`, not `asChild`.
- `brandAttributes` is applied at the `StorefrontLayout` root div (via `useSuspenseQuery`) so it covers both header and footer; `book.tsx` applies it again on its content div — that's fine, CSS custom properties cascade.
- `/$organizationSlug/$pageSlug` chrome was not tested in the browser (seed org had no published pages); the route uses the same layout so the shell is covered structurally.
