# Page image sizes plan

The storefront sends every page photo at its uploaded size (up to 2400 px), so a 472 px Photos tile loads a 1.1 MB file and phones download the same. This plan makes smaller WebP sizes of each page photo on upload, counts them in the page image quota, deletes them with the original, and gives storefront images `srcset`/`sizes` so browsers fetch roughly what they show. Issue: [#90](https://github.com/fraxxio/Sinwy/issues/90).

Run a phase with the `implementation-phase` skill. Finished phases and their logs are in [page-image-sizes-log.md](page-image-sizes-log.md).

## Status

| Phase | Title | Depends on | Status | Commit |
| --- | --- | --- | --- | --- |
| 1 | Make and store sizes on upload | – | done | `feat(backend, shared): store WebP sizes of page images on upload` |
| 2 | `srcset`/`sizes` on storefront images | 1 | done | `feat(web): give storefront page images srcset and sizes` |
| 3 | Code review and cleanup | 2 | done | `fix(backend): decode narrow page images fully and test upload cleanup` |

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

Verified facts and gotchas for later work on page images. Don't check them again.

- **`sharp` runs native only.** Its WebAssembly build writes corrupted lossy WebP, so `@img/sharp-wasm32` was removed (log, phase 1). On NixOS the backend, its tests and any sharp script need `LD_LIBRARY_PATH=$NIX_LD_LIBRARY_PATH` (README).
- **Puck's server `Render` deep-copies objects in a top-level block's `puck.metadata`**, so a `Map` arrives there as `{}`. `imageSizes` is passed as a function for that reason; `pageAddresses` (a Map) has the same exposure if a top-level block ever reads it (log, phase 2).
- `sizes` use the tile's width, but tiles crop with `object-cover`, so a landscape photo in a square tile is upscaled up to ~1.14× (accepted; log, phase 2).
