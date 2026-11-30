# Storefront SSR log

Finished phases of the [storefront SSR plan](storefront-ssr-plan.md), each with its spec and log entry.

## Phase 1: Format storefront prices in the business's locale

**Goal:** every price on the storefront (the booking page and the public page Services block) is formatted in the business's country locale, so it's the same on the server, in every browser, and in the server-rendered public pages that ship today.

**Files:**
- `Sinwy.WebFrontend/src/shared/lib/money.ts`: `formatMinorUnits`; add the country → locale helper next to it (e.g. `priceLocaleFor(country)`).
- `Sinwy.WebFrontend/src/shared/tests/money.test.ts`.
- `Sinwy.Shared/types/page/Page.ts`: `PublicPageDto.organization` gains `country`.
- `Sinwy.Backend/modules/pages/service.ts`: `getPublicPage` (around line 365) builds `organization`. `findPublicOrganizationPlan` in `Sinwy.Backend/modules/organizations/service.ts:139` needs to return `country` (its row comes from `findOrganizationBySlug`).
- `Sinwy.Backend/modules/pages/tests/pages.test.ts`: `readPublic` helper (line 163); public DTO assertions around line 495.
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `PageMetadata` / `pageMetadata` (lines 18–37) gain an optional locale; the Services block at line 152 uses it.
- `Sinwy.WebFrontend/src/modules/storefront/routes/$pageSlug.tsx`: passes the locale in `metadata`.
- `Sinwy.WebFrontend/src/modules/storefront/routes/book.tsx` (`Step`), `components/ServiceList.tsx`, `components/ConfirmStep.tsx`: format with the storefront's `organization.country` locale.

**Steps:**
- The helper takes `country: string | null` and returns a BCP 47 tag with Latin digits (Default 2). Use `en` for null or anything Intl rejects. It must never throw.
- Normalize spaces in `formatMinorUnits` output (Default 3). This applies to every caller; dashboard output only changes by the kind of space.
- `PageMetadata` gets an optional locale. Leave it unset in the dashboard editor and preview (Default 1), which then format with the browser locale as they do today.
- Pass the locale (or the country) down as a prop where a component formats prices. Don't add a React context for two components.

**Tests that matter:**
- Locale helper: LT, US, XK, null and an invalid code each give the expected tag or `en`. A country whose default digits aren't Latin (EG) still formats with Latin digits.
- `formatMinorUnits` with `fr-FR` contains no U+202F.
- The public page endpoint returns `organization.country`.

**Done when:** a seeded LT business's public page and booking page show `x,xx €`, whatever the browser locale. `bun run verify` passes.

**Verify:** Seed `pro-org` (country LT). Log in as the owner, create a page with a Services block and publish it. `curl /<orgSlug>/<pageSlug>`: the HTML shows each service price in LT format (`12,50 €`). Open the page signed out in Chromium with locale `en-US`: same prices, no hydration warnings in the console. Open `/<orgSlug>/book` (still browser-rendered in this phase): the service list shows LT-format prices. The dashboard editor preview still uses the browser locale (Default 1). Nothing is simulated; no email or Polar.

### Log (2026-11-30, `feat(web, backend, shared): format storefront prices in the business's locale`)
- Shipped: `priceLocaleFor(country)` in `src/shared/lib/money.ts` (Latin digits, `en` for null or anything Intl rejects); `formatMinorUnits` turns every whitespace into U+00A0. `PublicPageDto.organization.country` (via `findPublicOrganizationPlan`). `PageMetadata.priceLocale` (optional), set only by `$pageSlug.tsx`, used by the Services and Booking blocks. Booking page `Step`, `ServiceList` and `ConfirmStep` take a required `priceLocale`. Tests: locale helper (LT, US, XK, EG, null, invalid codes), `fr-FR` without U+202F, public page DTO carries `country`.
- Differs from plan: the Booking block on public pages uses the locale too (it shares the Services block's list). `PageMetadata.priceLocale` is typed `string | undefined` because of `exactOptionalPropertyTypes`. An unknown but well-formed region (`ZZ`) maximizes to `en-Latn-US` instead of falling back to `en`; both format the same.
- Checked in the running app (fresh `pro-org`, LT, two services created in the UI at 12.50 and 1234.50 EUR, published page with a Services block): `curl` of the public page has `12,50\xa0€` and `1\xa0234,50\xa0€`. Signed out in Chromium (`en-US`): same strings, no console warnings or errors. `/book` service list and the time step's service line: LT format. The dashboard editor canvas and the Preview route show `€12.50` / `€1,234.50` (browser locale). Not checked: the Confirm step's price (the seed has no business hours, so no times) and the Booking block on a public page.
