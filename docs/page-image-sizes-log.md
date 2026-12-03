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
