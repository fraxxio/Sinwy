# Page image sizes plan

The storefront sends every page photo at its uploaded size (up to 2400 px), so a 472 px Photos tile loads a 1.1 MB file and phones download the same. This plan makes smaller WebP sizes of each page photo on upload, counts them in the page image quota, deletes them with the original, and gives storefront images `srcset`/`sizes` so browsers fetch roughly what they show. Issue: [#90](https://github.com/fraxxio/Sinwy/issues/90).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-image-sizes-log.md](page-image-sizes-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Make and store sizes on upload | – | done | `feat(backend, shared): store WebP sizes of page images on upload` |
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

- **`sharp` runs native only.** Its WebAssembly build writes corrupted lossy WebP, so `@img/sharp-wasm32` was removed (log, phase 1). On this NixOS machine the backend, its tests, the `dev:*` scripts (e.g. `dev:login-as`) and any sharp script need `LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` (README); without it they fail with `Could not load the "sharp" module`. Four sizes of a 2400 px JPEG take ~120 ms natively.
- `fileUrl(key)` (`Sinwy.Backend/infrastructure/storage/storageClientTypes.ts`) makes absolute URLs `<origin>/api/files/<key>`; the editor stores that absolute URL as the Image `src` / Hero `image`. The storefront must derive size URLs from the src string alone (it renders on the server from stored content).
- Sweep and failure cleanup delete an upload's folder through `deletePageImageFiles` (`Sinwy.Backend/modules/pages/images.ts`): only a key matching `pages/<id>/<id>/<digits>.<jpg|png|webp>` deletes a folder; any other key deletes just that file. Phase 3 reviews this.
- `pageImageSrcSet(src)` in `Sinwy.Shared/types/page/PageImages.ts` is the src → `srcset` helper for phase 2; it accepts only absolute `http(s)://<host>/api/files/pages/<org>/<upload>/<width>.<ext>` srcs. Only the backend upload test exercises it so far.
- Where Image blocks render: page root, Section, Columns (2–4; `sm:grid-cols-2`, `lg:` up to 4) and Photos (only Images; up to four per row with `auto-fit … 1fr`, so n ≤ 4 photos each take 1/n of the row; `phoneLayout: "stack"` makes them one per row below `sm`). Hero's `image` is a full-bleed background of the page frame. The page frame is `max-w-5xl` (1024 px). Rules in `Sinwy.WebFrontend/src/shared/components/page-builder/blocks.tsx` (`COLUMNS`, `PHOTO_ROW`, `PHOTO_PHONE_LAYOUTS`, `PageFrame`); slots in `Sinwy.Shared/types/page/blocks/blocks.ts`.
- Puck 0.24's `SlotComponent` gives a render no access to its slot's items, so a Photos render can't count its photos; that is why `sizes` come from a pre-pass over `readPageContent`'s output.

---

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
