import type { BlockNode, BlockProps, BlockType } from "@sinwy/shared";
import { imageSrc } from "./urls";

/** Tailwind's `sm` and `lg` breakpoints, and `max-w-5xl`, the page frame's widest. */
const SM = 640;
const LG = 1024;
const FRAME = 1024;
/** The narrowest page gutter, both sides, around the frame on the storefront. */
const GUTTER = 32;

const RANGES = ["base", "sm", "lg"] as const;
type PerRange<T> = Record<(typeof RANGES)[number], T>;

/** How wide a slot renders in a breakpoint range: `fraction` of the viewport (of the frame from `lg`) less `inset` px. */
type Width = { fraction: number; inset: number };

const each = (value: number): PerRange<number> => ({
	base: value,
	sm: value,
	lg: value,
});

// The px values below mirror the classes in blocks.tsx.

/** Both sides of a Section's `PADDINGS`. */
const SECTION_INSETS: Record<
	ReadProps<"Section">["padding"],
	PerRange<number>
> = {
	none: each(0),
	small: each(32),
	medium: { base: 48, sm: 64, lg: 64 },
	large: { base: 64, sm: 112, lg: 112 },
};

const COLUMN_GAP = 16;
const COLUMN_COUNTS = {
	"2": { base: 1, sm: 2, lg: 2 },
	"3": { base: 1, sm: 2, lg: 3 },
	"4": { base: 1, sm: 2, lg: 4 },
};

const PHOTO_GAPS = { none: 0, small: 8, medium: 16, large: 32 };
const PHOTOS_PER_ROW = 4;

const FRAME_WIDTH: PerRange<Width> = {
	base: { fraction: 1, inset: GUTTER },
	sm: { fraction: 1, inset: GUTTER },
	lg: { fraction: 1, inset: 0 },
};

const map = (
	widths: PerRange<Width>,
	change: (width: Width, range: (typeof RANGES)[number]) => Width,
) =>
	Object.fromEntries(
		RANGES.map((range) => [range, change(widths[range], range)]),
	) as PerRange<Width>;

const inset = (widths: PerRange<Width>, by: PerRange<number>) =>
	map(widths, ({ fraction, inset }, range) => ({
		fraction,
		inset: inset + by[range],
	}));

/** One of `counts` tracks with `gap` px between them. */
const track = (
	widths: PerRange<Width>,
	counts: PerRange<number>,
	gap: number,
) =>
	map(widths, ({ fraction, inset }, range) => {
		const count = counts[range];
		return {
			fraction: fraction / count,
			inset: (inset + (count - 1) * gap) / count,
		};
	});

const vw = ({ fraction, inset }: Width) => {
	const percent = `${Math.round(fraction * 10_000) / 100}vw`;
	const px = Math.floor(inset);
	return px > 0 ? `calc(${percent} - ${px}px)` : percent;
};

/** A `sizes` attribute; from `lg` the frame is at its widest, so the width is fixed. */
const sizesAttribute = (widths: PerRange<Width>) => {
	const lg = Math.ceil(widths.lg.fraction * FRAME - widths.lg.inset);
	const sm = vw(widths.sm);
	const base = vw(widths.base);
	return [
		`(min-width: ${LG}px) ${lg}px`,
		...(sm === base ? [] : [`(min-width: ${SM}px) ${sm}`]),
		base,
	].join(", ");
};

type ReadProps<T extends BlockType> = Required<BlockProps<T>>;

/** `readPageContent` fills in every prop. */
const propsOf = <T extends BlockType>(node: BlockNode) =>
	node.props as unknown as ReadProps<T>;

/** A block in a Photos row that renders, so it takes a grid cell; an Image without a usable src renders nothing on the storefront. */
const takesCell = (node: BlockNode) =>
	node.type !== "Image" ||
	(typeof node.props["src"] === "string" &&
		imageSrc(node.props["src"]) !== null);

/** Block id → `sizes` for every Image and Hero in content read by `readPageContent`. */
export const imageSizes = (content: BlockNode[]) => {
	const sizes = new Map<string, string>();
	const walk = (nodes: BlockNode[], widths: PerRange<Width>) => {
		for (const node of nodes) {
			if (node.type === "Image" || node.type === "Hero")
				sizes.set(node.props.id, sizesAttribute(widths));
			if (node.type === "Section") {
				const { items, padding } = propsOf<"Section">(node);
				walk(items, inset(widths, SECTION_INSETS[padding]));
			}
			if (node.type === "Columns") {
				const { count, ...columns } = propsOf<"Columns">(node);
				const column = track(widths, COLUMN_COUNTS[count], COLUMN_GAP);
				for (const items of [
					columns.column1,
					columns.column2,
					columns.column3,
					columns.column4,
				].slice(0, Number(count)))
					walk(items, column);
			}
			if (node.type === "Photos") {
				const { items, gap, phoneLayout } = propsOf<"Photos">(node);
				const perRow = Math.min(items.filter(takesCell).length, PHOTOS_PER_ROW);
				if (perRow === 0) continue;
				walk(
					items,
					track(
						widths,
						{ ...each(perRow), ...(phoneLayout === "stack" && { base: 1 }) },
						PHOTO_GAPS[gap],
					),
				);
			}
		}
	};
	walk(content, FRAME_WIDTH);
	return sizes;
};
