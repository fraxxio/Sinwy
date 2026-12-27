import { type BlockNode, IMAGE_UPLOAD_LIMITS } from "@sinwy/shared";
import { SHAPE_RATIOS } from "#/shared/components/page-builder/blocks";
import { imageSrc } from "#/shared/components/page-builder/urls";

export const MAX_IMAGE_SIDE = 2400;

export type ImageEncoding =
	| { type: "image/png" }
	| { type: "image/jpeg"; quality: number };

const JPEG_STEPS: readonly ImageEncoding[] = [
	{ type: "image/jpeg", quality: 0.85 },
	{ type: "image/jpeg", quality: 0.7 },
];

/** The output size and the encodings to try in order until one fits the upload limit. */
export function planImageResize({
	width,
	height,
	type,
}: {
	width: number;
	height: number;
	type: string;
}) {
	const scale = Math.min(1, MAX_IMAGE_SIDE / Math.max(width, height));
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
		encodings:
			type === "image/png"
				? [{ type: "image/png" } as const, ...JPEG_STEPS]
				: JPEG_STEPS,
	};
}

export type ImageShape = "wide" | "square" | "auto";

export const shapeFor = (width: number, height: number): ImageShape => {
	const ratio = width / height;
	if (ratio >= 1.3) return "wide";
	if (ratio < 0.8) return "auto";
	return "square";
};

const SHAPE_NAMES: Record<ImageShape, string> = {
	wide: "Wide",
	square: "Square",
	auto: "Original",
};

const PHOTO_KINDS: Record<ImageShape, string> = {
	wide: "landscape",
	square: "square",
	auto: "portrait",
};

/** What the line under Shape says after an upload set `aspect` on a photo outside a row or the first one in it. */
export const uploadNotice = (
	photo: ImageShape,
	aspect: ImageShape,
	inRow: boolean,
) => {
	if (aspect !== photo)
		return `Set to ${SHAPE_NAMES[aspect]} so the photos in this row line up.`;
	const set = `Set to ${SHAPE_NAMES[aspect]} for your ${PHOTO_KINDS[photo]} photo.`;
	return inRow ? `${set} The other photos in this row match.` : set;
};

/** What the line under Shape says when an uploaded photo got its Shape from the photos already in its row. */
export const matchNotice = (aspect: ImageShape, isMixed: boolean) =>
	isMixed
		? `Set to ${SHAPE_NAMES[aspect]} because the photos in this row have different shapes.`
		: `Set to ${SHAPE_NAMES[aspect]} to match this row.`;

export type Crop = { hides: "top and bottom" | "sides"; fraction: number };

/** What a Shape cuts off a `width` × `height` photo, as the share of its height or width; null when it shows all of it. */
export const cropOf = (
	width: number,
	height: number,
	shape: unknown,
): Crop | null => {
	if (shape !== "wide" && shape !== "square") return null;
	if (!(width > 0 && height > 0)) return null;
	const photo = width / height;
	const frame = SHAPE_RATIOS[shape];
	if (photo === frame) return null;
	return photo < frame
		? { hides: "top and bottom", fraction: 1 - photo / frame }
		: { hides: "sides", fraction: 1 - frame / photo };
};

/** The settings preview dims any crop from this share up, and the line under Shape names crops from the next. */
export const CROP_FRAME_MIN = 0.01;
const CROP_HINT_MIN = 0.1;

export const cropHint = (shape: unknown, crop: Crop | null) =>
	crop && crop.fraction >= CROP_HINT_MIN
		? `${SHAPE_NAMES[shape as ImageShape]} hides the ${crop.hides} of this photo. Choose Original to show all of it.`
		: null;

/** How many photos the Photos panel lets a block reach; stored pages and drags may hold more. */
export const PANEL_PHOTO_LIMIT = 8;

const SHAPES: readonly unknown[] = [
	"wide",
	"square",
	"auto",
] satisfies ImageShape[];

/** A photo added to a row takes the shape every photo in it shares, otherwise Square. */
export const newPhotoShape = (
	photos: readonly Record<string, unknown>[],
): ImageShape => {
	const shared = photos[0]?.["aspect"];
	return SHAPES.includes(shared) &&
		photos.every((photo) => photo["aspect"] === shared)
		? (shared as ImageShape)
		: "square";
};

/** The address the canvas shows for a photo; null when it shows the slot as empty. */
const shownSrc = (src: unknown) =>
	typeof src === "string" ? imageSrc(src) : null;

/**
 * The first photo in a row sets its shape: Original if every slot has it, since it never crops; otherwise Wide for a
 * landscape photo, else Square.
 */
export const rowShape = (
	uploaded: ImageShape,
	slots: readonly Record<string, unknown>[],
): ImageShape => {
	if (slots.every((slot) => slot["aspect"] === "auto")) return "auto";
	return uploaded === "wide" ? "wide" : "square";
};

/** What the line under a photo's Shape says about its row: whether every photo the row shows has this `shape`. */
export const rowLine = (
	shape: unknown,
	slots: readonly Record<string, unknown>[],
) =>
	slots.every(
		(slot) => slot["aspect"] === shape || shownSrc(slot["src"]) === null,
	)
		? "Every photo in this row uses this shape."
		: "Choosing a shape sets it on every photo in this row.";

/**
 * The shape an upload into a Photos row gets: that of the other photos in it, which keep theirs, or a new one for the
 * row. `isMixed` says those photos have different shapes.
 */
export const uploadShape = (
	uploaded: ImageShape,
	slots: readonly Record<string, unknown>[],
	blockId: string,
): { aspect: ImageShape; isFirst: boolean; isMixed: boolean } => {
	const placed = slots.filter(
		(slot) => slot["id"] !== blockId && shownSrc(slot["src"]) !== null,
	);
	const isFirst = placed.length === 0;
	return {
		aspect: isFirst ? rowShape(uploaded, slots) : newPhotoShape(placed),
		isFirst,
		isMixed: placed.some((slot) => slot["aspect"] !== placed[0]?.["aspect"]),
	};
};

export type ShrunkImage = { blob: Blob; width: number; height: number };

export type ShrinkResult =
	| ({ ok: true } & ShrunkImage)
	| { ok: false; reason: "unreadable" | "too-large" };

const encode = (canvas: HTMLCanvasElement, encoding: ImageEncoding) =>
	new Promise<Blob | null>((resolve) =>
		canvas.toBlob(
			resolve,
			encoding.type,
			"quality" in encoding ? encoding.quality : undefined,
		),
	);

/** Decodes, scales and re-encodes a picked file, which also drops its EXIF data. */
export async function shrinkImage(file: Blob): Promise<ShrinkResult> {
	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		return { ok: false, reason: "unreadable" };
	}
	try {
		const plan = planImageResize({
			width: bitmap.width,
			height: bitmap.height,
			type: file.type,
		});
		const canvas = document.createElement("canvas");
		canvas.width = plan.width;
		canvas.height = plan.height;
		const context = canvas.getContext("2d");
		if (!context) return { ok: false, reason: "unreadable" };
		for (const encoding of plan.encodings) {
			context.clearRect(0, 0, plan.width, plan.height);
			if (encoding.type === "image/jpeg") {
				context.fillStyle = "#fff";
				context.fillRect(0, 0, plan.width, plan.height);
			}
			context.drawImage(bitmap, 0, 0, plan.width, plan.height);
			const blob = await encode(canvas, encoding);
			if (!blob) return { ok: false, reason: "unreadable" };
			if (blob.size <= IMAGE_UPLOAD_LIMITS.maxBytes)
				return { ok: true, blob, width: plan.width, height: plan.height };
		}
		return { ok: false, reason: "too-large" };
	} finally {
		bitmap.close();
	}
}

export type PhotoSlot = { id: string; number: number; src: string | null };

/** The Images in a Photos block, in slot order; `src` is null when the canvas would show the slot as empty. */
export function photoSlots(photos: BlockNode): PhotoSlot[] {
	const items = photos.props["items"];
	return (Array.isArray(items) ? (items as BlockNode[]) : []).map(
		(item, index) => ({
			id: item.props.id,
			number: index + 1,
			src: shownSrc(item.props["src"]),
		}),
	);
}
