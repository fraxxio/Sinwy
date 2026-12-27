import { describe, expect, it } from "bun:test";
import {
	cropHint,
	cropOf,
	type ImageEncoding,
	MAX_IMAGE_SIDE,
	matchNotice,
	newPhotoShape,
	photoSlots,
	planImageResize,
	rowLine,
	rowShape,
	shapeFor,
	uploadNotice,
	uploadShape,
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
	it("is Wide for a landscape photo and Square for any other", () => {
		expect(rowShape("wide", [{ aspect: "square" }])).toBe("wide");
		expect(rowShape("wide", [{ aspect: "wide" }, { aspect: "auto" }])).toBe(
			"wide",
		);
		expect(rowShape("auto", [{ aspect: "square" }])).toBe("square");
		expect(rowShape("square", [{ aspect: "wide" }])).toBe("square");
	});

	it("keeps Original when every slot has it", () => {
		const slots = [{ aspect: "auto" }, { aspect: "auto" }];
		expect(rowShape("wide", slots)).toBe("auto");
		expect(rowShape("square", slots)).toBe("auto");
		expect(rowShape("auto", slots)).toBe("auto");
	});
});

describe("uploadShape", () => {
	const slot = (id: string, aspect: string, src = "") => ({ id, src, aspect });
	const placed = (id: string, aspect: string) =>
		slot(id, aspect, "/api/files/pages/o/a.jpg");

	it("takes the shape of the photos already in the row, whatever the new one's is", () => {
		const into = (row: string) => [placed("a", row), slot("new", row)];
		expect(uploadShape("auto", into("wide"), "new")).toEqual({
			aspect: "wide",
			isFirst: false,
			isMixed: false,
		});
		expect(uploadShape("wide", into("square"), "new").aspect).toBe("square");
		for (const shape of ["wide", "square", "auto"] as const)
			expect(uploadShape(shape, into("auto"), "new").aspect).toBe("auto");
	});

	it("ignores the replaced photo's own shape and the empty slots", () => {
		expect(
			uploadShape(
				"wide",
				[placed("a", "wide"), placed("new", "auto"), slot("c", "square")],
				"new",
			),
		).toEqual({ aspect: "wide", isFirst: false, isMixed: false });
	});

	it("is Square when the photos in the row have different shapes", () => {
		expect(
			uploadShape(
				"wide",
				[placed("a", "wide"), placed("b", "auto"), slot("new", "wide")],
				"new",
			),
		).toEqual({ aspect: "square", isFirst: false, isMixed: true });
	});

	it("sets the row's shape when no other slot shows a photo", () => {
		expect(
			uploadShape("wide", [slot("new", "square"), slot("b", "square")], "new"),
		).toEqual({ aspect: "wide", isFirst: true, isMixed: false });
		expect(
			uploadShape("auto", [placed("new", "wide"), slot("b", "wide")], "new"),
		).toEqual({ aspect: "square", isFirst: true, isMixed: false });
		expect(
			uploadShape(
				"wide",
				[slot("a", "square", "javascript:alert(1)"), slot("new", "square")],
				"new",
			),
		).toEqual({ aspect: "wide", isFirst: true, isMixed: false });
	});
});

describe("rowLine", () => {
	const slot = (aspect: string, src = "/api/files/pages/o/a.jpg") => ({
		src,
		aspect,
	});

	it("says every photo has the shape when all the shown ones do", () => {
		const line = "Every photo in this row uses this shape.";
		expect(rowLine("wide", [slot("wide"), slot("wide")])).toBe(line);
		expect(
			rowLine("wide", [
				slot("wide"),
				slot("square", ""),
				slot("auto", "javascript:alert(1)"),
			]),
		).toBe(line);
	});

	it("says what choosing a shape does when a shown photo has another one", () => {
		expect(rowLine("square", [slot("square"), slot("wide")])).toBe(
			"Choosing a shape sets it on every photo in this row.",
		);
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

describe("matchNotice", () => {
	it("names the row's shape", () => {
		expect(matchNotice("wide", false)).toBe("Set to Wide to match this row.");
		expect(matchNotice("auto", false)).toBe(
			"Set to Original to match this row.",
		);
	});

	it("doesn't claim a match when the row's photos have different shapes", () => {
		expect(matchNotice("square", true)).toBe(
			"Set to Square because the photos in this row have different shapes.",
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
