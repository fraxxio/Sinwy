/** Widths of the WebP sizes made for an uploaded page image. */
export const PAGE_IMAGE_WIDTHS = [320, 640, 960, 1600] as const;

/** The sizes made for an original `width` px wide: those smaller than it. */
export const pageImageSizeWidths = (width: number) =>
	PAGE_IMAGE_WIDTHS.filter((size) => size < width);

/** File name of a size inside its upload's folder. */
export const pageImageSizeName = (width: number) => `${width}.webp`;

// <origin>/api/files/pages/<orgId>/<uploadId>/<width>.<ext>
const SIZED_SRC =
	/^(https?:\/\/[^/]+\/api\/files\/pages\/[\w-]+\/[\w-]+\/)(\d+)\.(?:jpg|png|webp)$/;

/** `srcset` for an uploaded page image's src: its sizes and the original. Null for a src without sizes (uploaded before sizes, or not an upload). */
export const pageImageSrcSet = (src: string) => {
	const match = SIZED_SRC.exec(src);
	if (!match) return null;
	const [, folder, widthText] = match;
	const width = Number(widthText);
	return [
		...pageImageSizeWidths(width).map(
			(size) => `${folder}${pageImageSizeName(size)} ${size}w`,
		),
		`${src} ${width}w`,
	].join(", ");
};
