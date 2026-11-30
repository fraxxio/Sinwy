# Storefront SSR plan

The storefront booking page (`/<org>/book`) arrives as server-rendered HTML, the way public pages already do, so customers see the business and its services before any script runs ([#92](https://github.com/fraxxio/Sinwy/issues/92)). Prices on every server-rendered storefront surface are formatted in the business's locale, so server and browser output match and the HTML stays the same for every visitor.

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [storefront-ssr-log.md](storefront-ssr-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Format storefront prices in the business's locale | – | done | `feat(web, backend, shared): format storefront prices in the business's locale` |
| 2 | Render the booking page on the server | 1 | done | `feat(web): render the storefront booking page on the server` |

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

None left: every phase is done. Details are in [storefront-ssr-log.md](storefront-ssr-log.md).

Final step, once the plan, log and docs are written: stop every dev server started during this plan's work, and delete its temporary files (screenshots, console logs, probe scripts).
