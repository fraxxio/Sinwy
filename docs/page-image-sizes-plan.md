# Page image sizes plan

The storefront sends every page photo at its uploaded size (up to 2400 px), so a 472 px Photos tile loads a 1.1 MB file and phones download the same. This plan makes smaller WebP sizes of each page photo on upload, counts them in the page image quota, deletes them with the original, and gives storefront images `srcset`/`sizes` so browsers fetch roughly what they show. Issue: [#90](https://github.com/fraxxio/Sinwy/issues/90).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-image-sizes-log.md](page-image-sizes-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Make and store sizes on upload | – | done | `feat(backend, shared): store WebP sizes of page images on upload` |
| 2 | `srcset`/`sizes` on storefront images | 1 | done | `feat(web): give storefront page images srcset and sizes` |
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

- **`sharp` runs native only.** Its WebAssembly build writes corrupted lossy WebP, so `@img/sharp-wasm32` was removed (log, phase 1). On this NixOS machine the backend, its tests, the `dev:*` scripts (e.g. `dev:login-as`) and any sharp script need `LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` (README); without it they fail with `Could not load the "sharp" module`.
- Sweep and failure cleanup delete an upload's folder through `deletePageImageFiles` (`Sinwy.Backend/modules/pages/images.ts`): only a key matching `pages/<id>/<id>/<digits>.<jpg|png|webp>` deletes a folder; any other key deletes just that file. Phase 3 reviews this.
- **Puck's server `Render` deep-copies objects in a top-level block's `puck.metadata`** (its field-transform walker), so a `Map` arrives there as `{}` while slot children get it intact. `imageSizes` is passed as a function for that reason; `pageAddresses` (a Map) has the same exposure if a top-level block ever reads it (log, phase 2).
- `sizes` use the tile's width, but tiles crop with `object-cover`, so a landscape photo in a square tile is upscaled up to ~1.14× (e2e finding, accepted for now; log, phase 2).
- Dev servers started in phase 2 are still running: backend :3001 (`/tmp/sinwy-dev/server.log`), web :3000 (`/tmp/sinwy-dev/web.log`). Temp files: `/tmp/sizes-e2e/`, `/tmp/sinwy-dev/`, `/tmp/sizes-probe/`, `.playwright-cli/page-*.yml`, `.playwright-cli/console-*.log`.

---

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
