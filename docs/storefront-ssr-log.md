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

## Phase 2: Render the booking page on the server

**Goal:** `/<org>/book` arrives as server-rendered HTML with the header, the current step's frame and the service list. The time and Confirm steps render after hydration, and the booking flow works as before with no hydration warnings.

**Files:**
- `Sinwy.WebFrontend/src/modules/storefront/routes/book.tsx`: the route options (`ssr: false` at line 48, `loader` at 50), `BookPage` (57; the unavailable state around 68), `BookingSteps` (117; `onPick` at 137), `Step` (177), `TimeStep` (216), `Confirm` (258).
- `Sinwy.WebFrontend/src/modules/storefront/components/ServiceList.tsx`: the row `<button>` with `onClick={() => onPick(service.id)}` (line 32) becomes a `Link` (Default 4); drop the `onPick` prop, keep `priceLocale`.
- Read only: `storefront/routes/$pageSlug.tsx` (pattern), `storefront/lib/storefront-queries.ts` (`storefrontQuery` returns null on a 404).

**Steps:**
- Remove `ssr: false`. The loader returns the storefront and throws `notFound()` when it's null. Move the "This booking page isn't available" empty state into `notFoundComponent`. Keep a null guard in `BookPage` that renders the same component, since a refetch after booking can come back null.
- `head`: `Book with <name>` plus the tagline as the meta description when there is one. On a miss the title is `Booking page not available`.
- Wrap `TimeStep` and `Confirm` (inside their `Step`) in `ClientOnly`, with a `Skeleton` fallback roughly the size of the picker or form. `Step`'s title, Back button and service line stay server-rendered.
- The deep-link behaviour must not change. `?service=<id>` opens the time step. An unknown or inactive id falls back to "Choose a service". A bad `date`/`start` drops back a step through `searchSchema`'s `.catch`.
- `ServiceList` rows become links to `?service=<id>` using the router's `Link` (keeping today's look, chevron and "Needs confirmation" badge), so they work before hydration. `BookingSteps` stops passing `onPick`.
- Nothing rendered on the server may read the session, `Date.now()`/`new Date()` or `window`. `useTrackEvent(slug, "view")` must still send exactly one view per page load.

**Tests that matter:**
- None as unit tests: the risks are SSR output and hydration, which the Verify covers.

**Done when:**
- `curl /<org>/book` returns 200 HTML with the organization's name, its service list with prices, and the `<title>`.
- `curl /<org>/book?service=<id>` returns 200 HTML with "Pick a time" and the service line. An unknown org returns 404 with the unavailable state.
- The booking flow works as before with no hydration warnings, and `bun run verify` passes.

**Verify:** Seed `bookable-org` (LT, has services) and a customer to log in with (the e2e skill's customer seed).
1. `curl -i /<orgSlug>/book`: 200. The HTML contains the org name, "Seeded for local testing", every active service name with LT-format prices, `<title>Book with <name></title>` and the meta description. It contains no session data.
2. `curl -i "/<orgSlug>/book?service=<id>"`: 200, "Pick a time" and the service line, no error markup.
3. `?service=nonexistent`: the HTML shows "Choose a service".
4. `curl -i /no-such-org/book`: 404 with "This booking page isn't available".
5. In Chromium, signed out, with browser locale `en-US`: open `/book`. No hydration warnings, and the prices are still in LT format. Pick a service (the URL gets `?service=`), and the times load. Pick a time to reach Confirm. Confirm sends you to log in. Log in as the customer, land back on Confirm and book. "Booked" shows, and a new `booking` row exists for the service and time (`psql service=sinwy_ro`).
6. Open `?service=<id>` directly: the time step works after load, and Back returns to the service list.
7. Clicking a service before hydration (JS disabled, or `curl` the link's href) reaches the time step URL.
8. One `view` analytics event per page load (no duplicate from SSR).

Nothing is simulated. Check any booking email through the e2e skill's email check.

### Log (2026-11-30, `feat(web): render the storefront booking page on the server`)
- Shipped: `book.tsx` is server-rendered. The loader throws `notFound()` on a null storefront; `BookingPageUnavailable` is the `notFoundComponent` and the null guard in `BookPage`. `head` gives `Book with <name>` plus the tagline as description, or `Booking page not available`. `TimeStep` and `Confirm` sit in `ClientOnly` with a `Skeleton` fallback (`h-64` / `h-96`). `ServiceList` rows are `Link`s (`from="/$organizationSlug/book" to="." search={{ service }}`), so the search is replaced and `date`/`start` drop; `onPick` is gone.
- Differs from plan: nothing. The Back button is still an `onClick` button, so it needs hydration (the plan only asked for it to be server-rendered).
- Checked in the running app (fresh `bookable-org` `seed-34d3d2d0`, a seeded customer): curl steps 1–4 (200 with title, meta, `25,00 €` / `80,00 €` with U+00A0, `href="/<org>/book?service=<id>"`; `?service=` shows "Pick a time", the service line and the skeleton; an unknown id shows "Choose a service"; unknown org 404 with the unavailable state). In Chromium (`en-US`, America/New_York), signed out: no console warnings or errors on `/book`, a direct `?service=` load or a direct Confirm URL; picked a time, Confirm showed `25,00 €`, sent to login, came back to Confirm and booked (row `a708fbaf-…`, confirmed, 10:30 Vilnius); customer and owner emails in the outbox. Back returns to the list. With JS disabled the service link reaches the time step. Exactly one `view` per page load, none from curl or step changes. Headless Chromium's views aren't stored (`HeadlessChrome` counts as a bot in `modules/analytics/service.ts`); counting them needs a normal Chrome user agent.
