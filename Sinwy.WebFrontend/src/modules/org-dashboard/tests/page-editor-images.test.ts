import { describe, expect, it } from "bun:test";
import {
	cropHint,
	cropOf,
	type ImageEncoding,
	MAX_IMAGE_SIDE,
	newPhotoShape,
	photoSlots,
	planImageResize,
	rowShape,
	shapeFor,
	uploadNotice,
} from "../components/page-editor/images";

const JPEG_STEPS: readonly ImageEncoding[] = [
	{ type: "image/jpeg", quality: 0.85 },
	{ type: "image/jpeg", quality: 0.7 },
];

describe("planImageResize", () => {
	it("keeps the size of an image that already fits", () => {
		const plan = planImageResize({
			width: 1200,
			height: 800,
			type: "image/jpeg",
		});
		expect([plan.width, plan.height]).toEqual([1200, 800]);
	});

	it("caps the longest side and keeps the proportions", () => {
		const landscape = planImageResize({
			width: 4000,
			height: 3000,
			type: "image/jpeg",
		});
		expect([landscape.width, landscape.height]).toEqual([MAX_IMAGE_SIDE, 1800]);
		const portrait = planImageResize({
			width: 3024,
			height: 4032,
			type: "image/heic",
		});
		expect([portrait.width, portrait.height]).toEqual([1800, MAX_IMAGE_SIDE]);
	});

	it("keeps a PNG as PNG first, then falls back to JPEG", () => {
		const plan = planImageResize({
			width: 800,
			height: 800,
			type: "image/png",
		});
		expect(plan.encodings).toEqual([{ type: "image/png" }, ...JPEG_STEPS]);
	});

	it("re-encodes everything else as JPEG at 0.85, then 0.7", () => {
		for (const type of ["image/jpeg", "image/webp", "image/gif", "image/avif"])
			expect(
				planImageResize({ width: 800, height: 600, type }).encodings,
			).toEqual(JPEG_STEPS);
	});

	it("never plans a zero-pixel side for an extreme panorama", () => {
		const plan = planImageResize({
			width: 100_000,
			height: 20,
			type: "image/jpeg",
		});
		expect([plan.width, plan.height]).toEqual([MAX_IMAGE_SIDE, 1]);
	});
});

describe("shapeFor", () => {
	it("picks wide from 1.3 up, square from 0.8 up to 1.3 and original below 0.8", () => {
		expect(shapeFor(1300, 1000)).toBe("wide");
		expect(shapeFor(1299, 1000)).toBe("square");
		expect(shapeFor(1000, 1000)).toBe("square");
		expect(shapeFor(800, 1000)).toBe("square");
		expect(shapeFor(799, 1000)).toBe("auto");
	});

	it("handles common photos and an extreme panorama", () => {
		expect(shapeFor(4000, 3000)).toBe("wide");
		expect(shapeFor(3000, 4000)).toBe("auto");
		expect(shapeFor(10_000, 500)).toBe("wide");
	});
});

describe("rowShape", () => {
	const photo = (aspect: string) => ({
		src: "/api/files/pages/o/a.jpg",
		aspect,
	});

	it("stays wide while every photo is landscape, ignoring empty slots", () => {
		expect(rowShape("wide", "square", [])).toBe("wide");
		expect(rowShape("wide", "square", [{ src: "", aspect: "square" }])).toBe(
			"wide",
		);
		expect(rowShape("wide", "wide", [photo("wide"), { aspect: "auto" }])).toBe(
			"wide",
		);
	});

	it("turns square when the new photo or any other one isn't landscape", () => {
		expect(rowShape("auto", "square", [])).toBe("square");
		expect(rowShape("square", "wide", [photo("wide")])).toBe("square");
		expect(rowShape("wide", "wide", [photo("square")])).toBe("square");
		expect(rowShape("wide", "square", [photo("auto")])).toBe("square");
	});

	it("keeps Original while the uploaded slot and every other photo have it", () => {
		expect(rowShape("wide", "auto", [])).toBe("auto");
		expect(rowShape("wide", "auto", [photo("auto"), { aspect: "auto" }])).toBe(
			"auto",
		);
		expect(rowShape("square", "auto", [photo("auto")])).toBe("auto");
		expect(rowShape("wide", "auto", [photo("wide")])).toBe("wide");
		expect(rowShape("wide", "wide", [photo("auto")])).toBe("square");
	});
});

describe("newPhotoShape", () => {
	const filled = (aspect: string) => ({ src: "/a.jpg", aspect });

	it("takes the shape every photo in the row shares, filled or empty", () => {
		expect(newPhotoShape([filled("wide"), filled("wide")])).toBe("wide");
		expect(newPhotoShape([{ aspect: "auto" }, { aspect: "auto" }])).toBe(
			"auto",
		);
		expect(newPhotoShape([filled("square"), { aspect: "square" }])).toBe(
			"square",
		);
	});

	it("is Square for a mixed row, an empty row or an unknown shape", () => {
		expect(newPhotoShape([filled("wide"), filled("square")])).toBe("square");
		expect(newPhotoShape([])).toBe("square");
		expect(newPhotoShape([{ aspect: "tall" }, {}])).toBe("square");
		expect(newPhotoShape([{}, {}])).toBe("square");
	});
});

describe("uploadNotice", () => {
	it("names the photo's shape for a Photo outside a row", () => {
		expect(uploadNotice("wide", "wide", false)).toBe(
			"Set to Wide for your landscape photo.",
		);
		expect(uploadNotice("auto", "auto", false)).toBe(
			"Set to Original for your portrait photo.",
		);
		expect(uploadNotice("square", "square", false)).toBe(
			"Set to Square for your square photo.",
		);
	});

	it("says the other photos match when the row takes the photo's shape", () => {
		expect(uploadNotice("wide", "wide", true)).toBe(
			"Set to Wide for your landscape photo. The other photos in this row match.",
		);
	});

	it("says the row lines up when it couldn't take the photo's shape", () => {
		expect(uploadNotice("auto", "square", true)).toBe(
			"Set to Square so the photos in this row line up.",
		);
		expect(uploadNotice("wide", "square", true)).toBe(
			"Set to Square so the photos in this row line up.",
		);
	});
});

describe("cropOf", () => {
	it("hides nothing of a 16:9 photo in Wide", () => {
		expect(cropOf(1600, 900, "wide")).toBeNull();
		expect(cropOf(1920, 1080, "wide")).toBeNull();
	});

	it("hides a quarter of a 4:3 photo's height in Wide, split top and bottom", () => {
		expect(cropOf(1200, 900, "wide")).toEqual({
			hides: "top and bottom",
			fraction: expect.closeTo(0.25, 10),
		});
	});

	it("hides the top and bottom of a portrait photo in Square", () => {
		expect(cropOf(900, 1200, "square")).toEqual({
			hides: "top and bottom",
			fraction: expect.closeTo(0.25, 10),
		});
	});

	it("hides the sides of a panorama in Square", () => {
		expect(cropOf(3000, 800, "square")).toEqual({
			hides: "sides",
			fraction: expect.closeTo(1 - 800 / 3000, 10),
		});
	});

	it("hides nothing in Original, or without a Shape or a size", () => {
		expect(cropOf(1200, 900, "auto")).toBeNull();
		expect(cropOf(1200, 900, undefined)).toBeNull();
		expect(cropOf(0, 0, "wide")).toBeNull();
	});
});

describe("cropHint", () => {
	it("names what the Shape hides and suggests Original from a tenth of the photo", () => {
		expect(cropHint("wide", cropOf(1200, 900, "wide"))).toBe(
			"Wide hides the top and bottom of this photo. Choose Original to show all of it.",
		);
		expect(cropHint("square", cropOf(3000, 800, "square"))).toBe(
			"Square hides the sides of this photo. Choose Original to show all of it.",
		);
	});

	it("says nothing when less than a tenth is hidden", () => {
		expect(cropHint("wide", { hides: "sides", fraction: 0.09 })).toBeNull();
		expect(cropHint("wide", null)).toBeNull();
	});
});

describe("photoSlots", () => {
	const image = (id: string, src: unknown) => ({
		type: "Image",
		props: { id, src, alt: "", aspect: "square" },
	});
	const photos = (items: unknown[]) => ({
		type: "Photos",
		props: { id: "photos", gap: "medium", items },
	});

	it("numbers the photos in slot order and keeps a safe src", () => {
		const src = "https://example.com/api/files/pages/org/a.jpg";
		expect(
			photoSlots(photos([image("b", ""), image("a", src), image("c", "")])),
		).toEqual([
			{ id: "b", number: 1, src: null },
			{ id: "a", number: 2, src },
			{ id: "c", number: 3, src: null },
		]);
	});

	it("counts an unsafe or missing src as empty, like the canvas", () => {
		expect(
			photoSlots(
				photos([
					image("script", "javascript:alert(1)"),
					image("blank", "   "),
					image("missing", undefined),
				]),
			).map((slot) => slot.src),
		).toEqual([null, null, null]);
	});

	it("has no rows when the block has no items", () => {
		expect(photoSlots({ type: "Photos", props: { id: "photos" } })).toEqual([]);
	});
});
