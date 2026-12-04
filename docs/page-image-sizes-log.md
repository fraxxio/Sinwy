# Page image sizes log

Finished phases of [page-image-sizes-plan.md](page-image-sizes-plan.md), each with its spec and log entry.

## Phase 1: Make and store sizes on upload

**Goal:** a page image upload stores the original plus its WebP sizes in one folder, counts all their bytes in the quota, and the sweep deletes the whole folder.

**Files:**
- `Sinwy.Backend/package.json`: add `sharp` and `@img/sharp-wasm32` (`bun add` from `Sinwy.Backend`).
- `Sinwy.Shared/types/page/PageUrls.ts` (or a new `Sinwy.Shared/types/page/PageImages.ts` exported from the page index): `PAGE_IMAGE_WIDTHS = [320, 640, 960, 1600]`, a function for the widths made for an original of width `w`, and the key/URL shape both sides use.
- `Sinwy.Backend/lib/image.ts`: `validateImage`, `ImageError`, `imageExtension`; add a function that decodes once and returns the displayed width and the WebP size buffers.
- `Sinwy.Backend/modules/pages/service.ts`: `uploadPageImage` (lines ~395–431), `deleteOrganizationPageImages`.
- `Sinwy.Backend/modules/pages/repository.ts`: `insertPageImageWithinLimit`, `pageImageBytesUsed`, `findUnusedPageImages`, `deletePageImages`.
- `Sinwy.Backend/modules/pages/sweep.ts`: `sweepUnusedPageImages`.
- Tests: `Sinwy.Backend/modules/pages/tests/pageImages.test.ts`, `pageImageSweep.test.ts`; purge coverage in `Sinwy.Backend/modules/organizations/tests/purge.test.ts`.
- `docs/org-rules-map.md` around line 231 (page images quota bullet).

**Steps:**
- Decode and make the sizes before `insertPageImageWithinLimit`, so the CPU work happens outside the organization lock; the row's `bytes` is the original plus every size.
- `store` puts the original and every size; if any put fails, or the transaction fails after storing, delete the folder with `deletePrefix` (best effort, logged as today).
- Keep the upload response unchanged: `src` is `fileUrl(<original key>)`, `usage` includes the sizes' bytes.
- Sweep: for a key in the new layout delete its folder with `deletePrefix`; a legacy key (`pages/<orgId>/<uuid>.<ext>`) keeps `delete(key)`. A failed delete keeps the row, as today. Put the key → "what to delete" rule in the pages module next to the key builder, not in `sweep.ts` inline.
- Map `sharp` decode failures and the pixel limit to `ImageError` so the controller's existing `respondImageError` handles them.
- Update `docs/org-rules-map.md`: an upload's smaller sizes count against the quota and go with it when it's swept or purged.

**Tests that matter:**
- Quota: an upload whose original fits but original + sizes would cross the limit is refused with `quota-exceeded`, and nothing is left in storage.
- The row's `bytes` equals the summed size of every file in the folder; returned `usage.used` matches.
- Width ladder: a 2400 px original gets 320/640/960/1600; an 800 px original gets 320/640 only; a 300 px original gets none. EXIF-rotated portrait JPEG records the displayed width.
- Undecodable bytes with valid magic bytes → 400 `unsupported-type`; over 40 MP → 413; neither leaves files or a row.
- Sweep deletes every file in an unused upload's folder and its row; a used upload keeps all files; a legacy flat key still sweeps.
- Purge still removes the organization's folders.

**Done when:**
- Uploading through the editor creates `.storage/pages/<orgId>/<uuid>/` with the original and the expected `.webp` sizes, and the `page_image` row's `bytes` is their sum.
- `bun run verify` exits 0.

**Verify:** Seed an organization on a paid plan with one draft page and log in as its owner. Generate a 3000×2000 JPEG under 2 MB. In the page editor add a Photos block and upload the photo to a slot. Expect: the photo shows in the slot; one new `page_image` row (`psql service=sinwy_ro`) whose `key` ends `/<uuid>/2400.jpg`; the folder `Sinwy.Backend/.storage/pages/<orgId>/<uuid>/` holds `2400.jpg`, `320.webp`, `640.webp`, `960.webp`, `1600.webp`; `bytes` equals their summed size; the editor's storage usage rose by that amount. Fetch `/api/files/<key with 640.webp>` and expect 200 `image/webp`. Nothing is simulated.

### Log (2026-12-03, `feat(backend, shared): store WebP sizes of page images on upload`)
- Shipped: `makeWebpSizes` in `Sinwy.Backend/lib/image.ts` reads the header (no pixel limit), refuses > 40 MP as `too-large`, then decodes with `limitInputPixels` and makes WebP q80 sizes from `autoOrient()` clones; any sharp failure is `unsupported-type` "Image could not be read". `uploadPageImage` makes sizes before the organization lock, stores `pages/<orgId>/<uuid>/<width>.<ext>` and `<w>.webp` sizes sequentially, and counts all their bytes in one row; any failure after storing started deletes the folder. Sweep deletes via `deletePageImageFiles` (folder for new keys, file for legacy). Shared `PageImages.ts`: `PAGE_IMAGE_WIDTHS`, `pageImageSizeWidths`, `pageImageSizeName`, `pageImageSrcSet`. Tests: width ladder (2400/800/300 px, EXIF-rotated), bytes = folder total = usage, sizes-cross-quota refusal, undecodable and truncated bytes → 400, 40 MP → 413, srcset entries served as WebP at their widths, sweep of folders and legacy files, purge of upload folders. `docs/org-rules-map.md` updated.
- Differs from plan: dropped `@img/sharp-wasm32`. The e2e check found its lossy WebP output corrupted (horizontal streaks; mean pixel error ~15 vs ~1.6 native at q80, for any effort/preset/SIMD setting; only lossless was clean) and its parallel 320 px output not deterministic. The native build loads on this NixOS machine with `LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH`; the product owner chose native only, so a host without it fails loudly instead of serving broken photos. README documents the variable. Bun left stale `sharp-wasm32` links in `node_modules` after `bun remove`; they were deleted by hand. A truncated photo narrower than 320 px makes no sizes, so it isn't fully decoded and is stored as is.
- Checked in the running app: e2e (subagent, real editor upload of a 3000×2000 JPEG into a Photos slot on a Starter org): one row with key `…/<uuid>/2400.jpg`; the folder holds `2400.jpg`, `320/640/960/1600.webp` (368,217 + 2,632 + 5,488 + 9,956 + 30,350 = 416,643 bytes), equal to the row `bytes` and the usage increase in the upload response; every file served 200 with the right type. The WebP sizes, decoded by sharp and Chromium, match the resized original (mean pixel error 1.6–2.0). The editor shows no storage usage, so usage was read from the upload response. The first e2e run (on the WebAssembly build) found the corrupted WebP output and left four extra uploads in the seeded org, encoded with that build; the sweep removes them. Not checked: the storefront serving sizes (phase 2).

## Phase 2: `srcset`/`sizes` on storefront images

**Goal:** storefront Image blocks and Hero backgrounds offer their sizes with a `sizes` that matches where they render, so a phone loads a small file.

**Files:**
- `Sinwy.Shared/types/page/PageImages.ts`: `pageImageSrcSet` (src → `srcset`, null for legacy or foreign URLs) and `PAGE_IMAGE_WIDTHS`; add its unit tests in the web tests (Shared has no test runner).
- `Sinwy.WebFrontend/src/shared/components/page-builder/PageDocumentView.tsx`: `PageDocumentView` (computes `readPageContent` and passes `metadata` to `Render`).
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `PageMetadata`, `pageMetadata`, `BLOCK_RENDERS.Image`, `BLOCK_RENDERS.Hero`, `COLUMNS`, `PHOTO_ROW`, `PHOTO_PHONE_LAYOUTS`, `PageFrame`.
- Callers of `PageDocumentView`: `Sinwy.WebFrontend/src/modules/storefront/routes/$pageSlug.tsx`, `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.$id.preview.tsx`.
- Page editor canvas (no change expected; it renders without sizes): `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.$id.edit.tsx`.
- Tests: `Sinwy.WebFrontend/src/shared/tests/page-document-view.test.ts` (existing SSR tests of `PageDocumentView`).

**Steps:**
- Add a pure function that walks the `BlockNode[]` from `readPageContent` and returns block id → `sizes` for each Image and Hero, using the layout rules in the standing notes: Photos with n Images is 1/n of its container, counting only what takes a grid cell on the storefront (an empty Image renders null; check whether Puck still leaves a wrapper cell for it) (100vw below `sm` when `phoneLayout` is `stack`); Columns divide by their count at `sm`/`lg`; everything is capped at the 1024 px frame. Over-estimating by a section's padding is fine.
- `PageDocumentView` adds that map to the metadata it passes to `Render`; `pageMetadata` reads it (default empty).
- Image and Hero emit `srcset` + `sizes` only when the src has sizes and the map has an entry; otherwise exactly today's markup. Keep `src` as the original as the fallback.
- Keep Image's `loading="lazy"`; the Hero background stays eager.
- No markup change in the editor canvas.

**Tests that matter:**
- The sizes pre-pass for: root Image, Photos with 1/2/4 photos in `row` and `stack`, Image in 3 Columns, Hero, nested Section; ids are per block, not per type.
- `srcset` from a src: new-layout 2400 px JPEG lists the four sizes plus `2400w`; an 800 px original lists 320, 640 and `800w`; a legacy key, an external URL and a root-relative path give null.
- SSR markup of a storefront page with a Photos row contains `srcset` and `sizes`; a legacy photo renders a plain `src`.

**Done when:**
- On a phone, a Photos row loads images no wider than about twice their shown width in device pixels (Default 5); on desktop the issue's 472 px tile loads the 960 size at DPR 2 or the 640 size at DPR 1, not the 2400 original.
- `bun run verify` exits 0.

**Verify:** Seed an organization with a published page whose content has a Photos row of four photos uploaded through the editor after phase 1 (3000×2000 and 2000×3000 JPEGs under 2 MB), plus a Hero with an uploaded background; or upload them in the editor and publish. Open the storefront page in `bunx playwright-cli` at 390×844 with device scale factor 2: for each photo, read `img.currentSrc`, `naturalWidth` and the rendered width; expect a `.webp` size with `naturalWidth` ≤ 2 × rendered width × 2 (or the 320 size), and the network log shows no request for the `2400.jpg` originals. Switch the Photos block to phone layout "stack", republish, reload: each photo spans the width and loads the 960 size. At 1280×800, DPR 1: each tile loads 320 or 640, the Hero loads 1600 or the original. A photo uploaded before phase 1 still shows with a plain `src`. Nothing is simulated.

### Log (2026-12-04, `feat(web): give storefront page images srcset and sizes`)
- Shipped: `imageSizes` (`Sinwy.WebFrontend/src/shared/components/page-builder/image-sizes.ts`) walks `readPageContent`'s output and gives each Image and Hero a `sizes` with three ranges (below `sm`, `sm`, and from `lg` as fixed px in the 1024 px frame). It subtracts the storefront's narrowest gutter (32 px), Section padding, and Columns and Photos gaps. Photos counts only Images with a usable src (an empty Image renders null and Puck adds no wrapper, so it takes no cell), at most 4 per row, full width below `sm` when stacked. `PageDocumentView` passes it as `metadata.imageSizes`; `sizedImage` in `blocks.tsx` adds `srcSet`/`sizes` before `src` when both the entry and `pageImageSrcSet` exist. The editor canvas and legacy or external srcs render exactly as before. Tests: `image-sizes.test.ts` (root Image and Hero, Photos with 1/2/4/5 photos in row and stack, an empty photo, 3 Columns, a nested Section with per-block ids, the issue's 472 px tile; `pageImageSrcSet` for 2400 px, 800 px, legacy, external and root-relative srcs) and an SSR test in `page-document-view.test.ts`.
- Differs from plan: `imageSizes` in the metadata is a lookup function, not a Map. Puck 0.24's server `Render` runs a top-level item's props, `puck.metadata` included, through its field-transform walker (`walkObject`), which copies every non-array object, so a Map reached the top-level Hero as `{}` while slot children got it intact. Sizes subtract Section padding and gaps instead of over-estimating, because the issue's tile is exactly a medium Section (64 px) with two photos and a 16 px gap: `(1024 - 64 - 16) / 2 = 472 px`, which picks 960 at DPR 2 only if the padding is counted.
- Checked in the running app: e2e (subagent; Starter org; four photos (two 3000×2000, two 2000×3000) and a Hero uploaded through the editor and published). Phone 390×844 DPR 2, row: tiles load `320.webp`, the Hero `960.webp`, and no `.jpg` original is requested. Stacked, republished: every photo spans the width and loads `960.webp`. Desktop 1280×800 DPR 1: tiles `320.webp` (244 px), Hero `1600.webp`. A pre-phase-1 upload and an external src render a plain `src`. The editor canvas has no `srcset`. No console or server-log errors. Finding, accepted for now: `sizes` is the tile's width but tiles crop with `object-cover`, so a landscape photo in a square tile is drawn ~1.5× the tile width and upscaled up to ~1.14× (desktop: 320 in a 244 px tile; phone stack: 960 for 1074 device px). Not checked in the browser: the 472 px tile itself (its `sizes` is unit-tested; Chromium then picks 640 at DPR 1 and 960 at DPR 2), and real iOS/Android devices.

## Phase 3: Code review and cleanup

**Goal:** the sweep, purge and quota changes are reviewed, the plan and docs are final, and nothing temporary is left.

**Files:**
- Phase 1: `Sinwy.Backend/lib/image.ts` (`makeWebpSizes`), `Sinwy.Backend/modules/pages/images.ts` (`uploadPageImage`, `deletePageImageFiles`, sweep), the organization purge path, `Sinwy.Shared/types/page/PageImages.ts`.
- Phase 2: `Sinwy.WebFrontend/src/shared/components/page-builder/image-sizes.ts`, `blocks.tsx` (`sizedImage`, `pageMetadata`), `PageDocumentView.tsx`.
- `docs/org-rules-map.md`; this plan and its log.

**Steps:**
- Review phases 1–2 with focus on data deletion (sweep and failure cleanup can't delete another upload's or organization's folder; `deletePrefix` input is always a built key's folder), quota accounting (bytes counted equal bytes stored, no path stores files without a row past the cleanup), and decode safety (pixel limit, decode errors).
- Fix confirmed findings in this phase's commit.
- Confirm `docs/org-rules-map.md` matches the shipped behaviour.
- Final step: stop every dev server started during the plan's work unless the user asked to keep it running, and delete temporary files the plan's work created (probe scripts, generated test photos, screenshots, browser console logs).

**Tests that matter:**
- Whatever the review finds untested on the deletion and quota paths.

**Done when:**
- Review findings are fixed or recorded as accepted in the log; `bun run verify` exits 0.

**Verify:** None.

### Log (2026-12-04, `fix(backend): decode narrow page images fully and test upload cleanup`)
- Shipped: review of phases 1–2 on deletion, quota and decode safety. One fix: a photo of 320 px or narrower gets no sizes, so nothing decoded it past the header, and a corrupt body behind a valid header was stored; `makeWebpSizes` now decodes it (`stats()`) when there are no sizes. New tests: a truncated narrow JPEG → 400; a size that fails to store → 500 with no row and no files left; a legacy key named like a width (`pages/<org>/1000.png`) sweeps alone and leaves the organization's upload folders.
- Review, no change needed: a folder is deleted only for a key matching `pages/<id>/<id>/<digits>.<jpg|png|webp>`, and the trailing `/` keeps one upload's prefix from matching another's; `deletePrefix` refuses empty, `.` and `..` segments; failure cleanup only deletes the folder `newPageImageKeys` just made; the row's `bytes` is the sum of the bytes written; a quota refusal stores nothing because `store` runs after the limit check, inside the transaction; the 40 MP check uses the header before any decode, and decoding is limited to 40 MP too.
- Accepted: if the cleanup's `deletePrefix` fails, the files stay without a row (logged as a warning, same as before sizes). Memory use of four resizes of a 40 MP photo running at once wasn't measured.
- Differs from plan: nothing. `docs/org-rules-map.md` already matched; it now also points to `images.ts`.
- Checked in the running app: nothing (review phase). Dev servers from phase 2 stopped; `/tmp/sizes-e2e/`, `/tmp/sinwy-dev/` and the `.playwright-cli` page snapshots and console logs deleted (`/tmp/sizes-probe/` was already gone).
