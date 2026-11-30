# Storefront SSR plan

The storefront booking page (`/<org>/book`) arrives as server-rendered HTML, the way public pages already do, so customers see the business and its services before any script runs ([#92](https://github.com/fraxxio/Sinwy/issues/92)). Prices on every server-rendered storefront surface are formatted in the business's locale, so server and browser output match and the HTML stays the same for every visitor.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [storefront-ssr-log.md](storefront-ssr-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Format storefront prices in the business's locale | – | done | `feat(web, backend, shared): format storefront prices in the business's locale` |
| 2 | Render the booking page on the server | 1 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Time and Confirm steps render only in the browser.** The server renders each step's title, Back button and service line, plus a placeholder where the picker or Confirm form goes. Times are fetched in the browser either way.
- **Prices use the business's locale, derived from its country.** For example LT gives `12,50 €` and US gives `€12.50`, the same for every visitor. A business with no country uses `en`. We rejected `Accept-Language` because the HTML would differ per visitor language, and a fixed `en` because it ignores local conventions.
- **An unavailable booking page answers HTTP 404**, the same as public pages, with the existing "This booking page isn't available" empty state.
- **The booking page gets a `<title>` and meta description:** `Book with <org name>`, plus the tagline as the description when there is one. On a 404 the title is `Booking page not available`.

### Defaults (not yet confirmed; change only if asked)

1. The dashboard page editor and preview keep the browser's locale for prices. They are `ssr: false`, so they can't mismatch, and their data (`OrganizationSummary`) has no country.
2. The derived locale forces Latin digits (`-u-nu-latn`), so an Egyptian business's prices don't show Arabic-Indic digits on an English page.
3. `formatMinorUnits` turns every space Intl puts in a currency string into U+00A0. That way an ICU version difference between Bun and the browser (U+202F vs U+00A0, e.g. for `fr-FR`) can't cause a hydration mismatch.
4. The "Choose a service" rows become links (`?service=<id>`), so they work before hydration and crawlers can follow them.
5. No `Cache-Control` header is added. This plan only keeps session data out of the server-rendered part.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **Why the route is `ssr: false` today:** the public page phase (`7d91db2`) left it there because the route reads `authClient.useSession()` and `todayIn(timezone)`. The session is used only inside `Confirm`'s submit handler and never rendered. Today's date is used only in `TimeStep`.
- **Session on the server:** `authClient.useSession()` gives no session on the server and on the first browser render. `Header.tsx` already uses it on the server-rendered public pages with no hydration warnings. So the server-rendered HTML never depends on the visitor's session.
- **Storefront data is session-free:** server-side, `api()` (`src/shared/lib/api.ts`) forwards the request's cookies to `BACKEND_URL`. However, `getStorefrontHandler` (`Sinwy.Backend/modules/bookings/controller.ts:251`) doesn't read the session. `trackEvent` / `useTrackEvent` (`storefront/lib/track.ts`) only run in an effect.
- **SSR inheritance:** a child route can only be more restrictive than its parent. The `/$organizationSlug` layout (`storefront/routes/route.tsx`) is a server-rendered `<main>` wrapper. `index.tsx` redirects to `/book` on the server (307).
- **Pattern to copy:** `storefront/routes/$pageSlug.tsx`. Its loader throws `notFound()` on a null query result, so the server answers HTTP 404. It also has `notFoundComponent`, and its `head` reads `loaderData`. `ClientOnly` (with a `fallback`) and `useHydrated` are exported from `@tanstack/react-router`. `Skeleton` is in `src/shared/components/ui/skeleton.tsx`.
- **Prices are already server-safe (phase 1):** `BookingSteps` computes `priceLocaleFor(storefront.organization.country)` once and passes `priceLocale` (a required prop) to `Step`, `ServiceList` and `Confirm` → `ConfirmStep`. Server HTML and an `en-US` browser render the same `12,50 €` (U+00A0 spaces) with no hydration warnings on the public page. Keep passing `priceLocale` to anything new that formats a price.
- **Not yet checked in the browser:** the Confirm step's price. Phase 1's e2e couldn't reach Confirm because `pro-org` has no business hours. Phase 2's Verify step 5 should confirm it shows `x,xx €`.
- **Seeds:** `bun run dev:seed-scenario bookable-org` (`Sinwy.Backend/scripts/dev/seedScenario.ts`) seeds a business with country `LT`, city Vilnius, tagline "Seeded for local testing", services and bookings. `pro-org` is the Professional owner, for pages; it seeds no services or business hours. Seed fresh orgs rather than reusing old ones.

---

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

Final step, once the plan, log and docs are written: stop every dev server started during this plan's work, and delete its temporary files (screenshots, console logs, probe scripts).
