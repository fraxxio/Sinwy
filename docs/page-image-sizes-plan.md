# Page image sizes plan

The storefront sends every page photo at its uploaded size (up to 2400 px), so a 472 px Photos tile loads a 1.1 MB file and phones download the same. This plan makes smaller WebP sizes of each page photo on upload, counts them in the page image quota, deletes them with the original, and gives storefront images `srcset`/`sizes` so browsers fetch roughly what they show. Issue: [#90](https://github.com/fraxxio/Sinwy/issues/90).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-image-sizes-log.md](page-image-sizes-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Make and store sizes on upload | – | todo | |
| 2 | `srcset`/`sizes` on storefront images | 1 | todo | |
| 3 | Code review and cleanup | 2 | todo | |

## Decisions

Settled with the product owner. Ask before changing any of them.

- **Sizes are made on the server, on upload,** with `sharp`. Not in the browser and not on request.
- **Sizes are WebP.** The original stays as uploaded (JPEG, PNG or WebP).
- **Widths 320, 640, 960 and 1600,** only those smaller than the original's width; the original is the largest entry in `srcset`.
- **Photos uploaded before this ships keep a plain `src`.** No backfill: nothing is in production, and a re-upload gets sizes.
- **Sizes count in the page image quota** and are swept and purged with their original (from the issue).

### Defaults (not yet confirmed; change only if asked)

1. New key layout: one folder per upload, `pages/<orgId>/<uuid>/<width>.<ext>` for the original (`<width>` is its displayed width in px after EXIF orientation) and `pages/<orgId>/<uuid>/<w>.webp` for each size. The width in the original's name is how the storefront knows which sizes exist, so page content needs no new props.
2. One `page_image` row per upload, as today; its `bytes` is the original plus all its sizes. No schema change.
3. WebP quality 80, resize with `withoutEnlargement`, EXIF orientation applied (`rotate()`) before resizing.
4. Images over 40 megapixels are refused as `too-large` ("Image must be 40 megapixels or smaller") via `limitInputPixels`; the editor shrinks to 2400 px so it never hits this. A file whose magic bytes pass but `sharp` can't decode is refused as `unsupported-type`.
5. "Twice their shown width" in the issue's Done when is read in device pixels: the loaded file is at most about 2× the tile's CSS width × DPR, or it is the 320 size.
6. `sizes` are computed per Image block from the page's block tree in a pre-pass and handed to the renders through Puck metadata; a render without an entry (editor canvas, legacy photo, external URL) emits a plain `src` and no `srcset`.

## Standing notes

Verified facts and gotchas the remaining phases rely on. Don't check them again. Each phase prunes this list when it finishes.

- **`sharp` on this dev machine (NixOS):** the native build fails to load (`libstdc++.so.6: cannot open shared object file`). Installing `@img/sharp-wasm32` next to `sharp` makes sharp fall back to WebAssembly and it works (sharp 0.35.6, Bun 1.3.13). Add both to `Sinwy.Backend` `dependencies`; CI (`ubuntu-latest`) and normal Linux hosts load the native build first.
- **Speed on WebAssembly:** a worst-case 2400×1800 noisy JPEG (3 MB) → four WebP sizes took ~850 ms total (sizes 8 KB, 71 KB, 224 KB, 785 KB). Fine for an upload; keep `sharp` work outside the organization lock in `insertPageImageWithinLimit`.
- `sharp(...).metadata()` on non-image bytes throws `Input buffer contains unsupported image format`.
- `fileUrl(key)` (`Sinwy.Backend/infrastructure/storage/storageClientTypes.ts`) makes absolute URLs `<origin>/api/files/<key>`; the editor stores that absolute URL as the Image `src` / Hero `image`. The storefront must derive size URLs from the src string alone (it renders on the server from stored content).
- Local storage serves files with `Cache-Control: public, max-age=31536000, immutable` and Bun infers `Content-Type` from the extension, so `.webp` sizes need no serving change.
- `storageClient.deletePrefix(prefix)` needs a folder path ending in `/` with no empty, `.` or `..` segment; missing is fine. The organization purge already deletes `pages/<orgId>/`, which covers the new folders.
- The sweep (`findUnusedPageImages` in `Sinwy.Backend/modules/pages/repository.ts`) keeps an image while `strpos(page_content.content::text, key) > 0` for any of the organization's saved versions; `key` is the original's key, which the src contains, so the layout above keeps that match working.
- Where Image blocks render: page root, Section, Columns (2–4; `sm:grid-cols-2`, `lg:` up to 4) and Photos (only Images; up to four per row with `auto-fit … 1fr`, so n ≤ 4 photos each take 1/n of the row; `phoneLayout: "stack"` makes them one per row below `sm`). Hero's `image` is a full-bleed background of the page frame. The page frame is `max-w-5xl` (1024 px). Rules in `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx` (`COLUMNS`, `PHOTO_ROW`, `PHOTO_PHONE_LAYOUTS`, `PageFrame`); slots in `Sinwy.Shared/types/page/blocks/blocks.ts`.
- Puck 0.24's `SlotComponent` gives a render no access to its slot's items, so a Photos render can't count its photos; that is why `sizes` come from a pre-pass over `readPageContent`'s output.

---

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

---

## Phase 2: `srcset`/`sizes` on storefront images

**Goal:** storefront Image blocks and Hero backgrounds offer their sizes with a `sizes` that matches where they render, so a phone loads a small file.

**Files:**
- The shared helper from phase 1 that turns a src into its `srcset` (null for legacy or foreign URLs).
- `Sinwy.WebFrontend/src/shared/components/page-builder/PageDocumentView.tsx`: `PageDocumentView` (computes `readPageContent` and passes `metadata` to `Render`).
- `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx`: `PageMetadata`, `pageMetadata`, `BLOCK_RENDERS.Image`, `BLOCK_RENDERS.Hero`, `COLUMNS`, `PHOTO_ROW`, `PHOTO_PHONE_LAYOUTS`, `PageFrame`.
- Callers of `PageDocumentView`: `Sinwy.WebFrontend/src/modules/storefront/routes/$pageSlug.tsx`, `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.$id.preview.tsx`.
- Page editor canvas (no change expected; it renders without sizes): `Sinwy.WebFrontend/src/modules/org-dashboard/routes/_shell.pages.$id.edit.tsx`.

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

---

## Phase 3: Code review and cleanup

**Goal:** the sweep, purge and quota changes are reviewed, the plan and docs are final, and nothing temporary is left.

**Files:** the phase 1 and 2 commits; `docs/org-rules-map.md`; this plan and its log.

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
