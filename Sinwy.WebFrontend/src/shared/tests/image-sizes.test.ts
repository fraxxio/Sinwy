import { describe, expect, test } from "bun:test";
import { pageImageSrcSet } from "@sinwy/shared";
import { imageSizes } from "../components/page-builder/image-sizes";
import { readPageContent } from "../components/page-builder/PageDocumentView";

let nextId = 0;

const block = (type: string, props: Record<string, unknown> = {}) => ({
	type,
	props: { id: `${type}-${++nextId}`, ...props },
});

const photo = (src = "https://app.example/photo.jpg") =>
	block("Image", { src });

const sizesOf = (content: unknown[]) =>
	imageSizes(
		readPageContent({
			schemaVersion: 2,
			data: { root: { props: {} }, content },
		}),
	);

const idOf = (node: { props: { id: string } }) => node.props.id;

const FRAME = "(min-width: 1024px) 1024px, calc(100vw - 32px)";

describe("imageSizes", () => {
	test("an Image or Hero outside any layout spans the frame", () => {
		const image = photo();
		const hero = block("Hero", { image: "https://app.example/hero.jpg" });
		const sizes = sizesOf([image, hero]);
		expect(sizes.get(idOf(image))).toBe(FRAME);
		expect(sizes.get(idOf(hero))).toBe(FRAME);
	});

	test("Photos splits the row between its photos, side by side on a phone", () => {
		const one = photo();
		const two = [photo(), photo()];
		const four = [photo(), photo(), photo(), photo()];
		const sizes = sizesOf([
			block("Photos", { phoneLayout: "row", gap: "medium", items: [one] }),
			block("Photos", { phoneLayout: "row", gap: "medium", items: two }),
			block("Photos", { phoneLayout: "row", gap: "small", items: four }),
		]);
		expect(sizes.get(idOf(one))).toBe(FRAME);
		for (const node of two)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 504px, calc(50vw - 24px)",
			);
		for (const node of four)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 250px, calc(25vw - 14px)",
			);
	});

	test("stacked Photos span the width below sm", () => {
		const one = photo();
		const two = [photo(), photo()];
		const four = [photo(), photo(), photo(), photo()];
		const sizes = sizesOf([
			block("Photos", { phoneLayout: "stack", items: [one] }),
			block("Photos", { phoneLayout: "stack", gap: "medium", items: two }),
			block("Photos", { phoneLayout: "stack", gap: "small", items: four }),
		]);
		expect(sizes.get(idOf(one))).toBe(FRAME);
		for (const node of two)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 504px, (min-width: 640px) calc(50vw - 24px), calc(100vw - 32px)",
			);
		for (const node of four)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 250px, (min-width: 640px) calc(25vw - 14px), calc(100vw - 32px)",
			);
	});

	test("a row of more than four photos wraps four to a row", () => {
		const five = [photo(), photo(), photo(), photo(), photo()];
		const sizes = sizesOf([
			block("Photos", { phoneLayout: "row", gap: "small", items: five }),
		]);
		for (const node of five)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 250px, calc(25vw - 14px)",
			);
	});

	test("a photo without a src takes no cell in the row", () => {
		const shown = photo();
		const sizes = sizesOf([
			block("Photos", {
				phoneLayout: "row",
				items: [shown, block("Image", { src: "" })],
			}),
		]);
		expect(sizes.get(idOf(shown))).toBe(FRAME);
	});

	test("an Image in 3 Columns takes a third from lg and a half from sm", () => {
		const image = photo();
		const sizes = sizesOf([
			block("Section", {
				padding: "none",
				items: [
					block("Columns", {
						count: "3",
						column1: [],
						column2: [],
						column3: [image],
					}),
				],
			}),
		]);
		expect(sizes.get(idOf(image))).toBe(
			"(min-width: 1024px) 331px, (min-width: 640px) calc(50vw - 24px), calc(100vw - 32px)",
		);
	});

	test("a Section's padding narrows what's inside it, per block", () => {
		const image = photo();
		const pair = [photo(), photo()];
		const sizes = sizesOf([
			block("Section", {
				padding: "medium",
				items: [
					image,
					block("Photos", { phoneLayout: "row", gap: "medium", items: pair }),
				],
			}),
		]);
		expect(sizes.get(idOf(image))).toBe(
			"(min-width: 1024px) 960px, (min-width: 640px) calc(100vw - 96px), calc(100vw - 80px)",
		);
		for (const node of pair)
			expect(sizes.get(idOf(node))).toBe(
				"(min-width: 1024px) 472px, (min-width: 640px) calc(50vw - 56px), calc(50vw - 48px)",
			);
	});

	test("only Images and Heroes get sizes", () => {
		const sizes = sizesOf([
			block("Section", { items: [block("Heading", { text: "Hi" })] }),
		]);
		expect(sizes.size).toBe(0);
	});
});

describe("pageImageSrcSet", () => {
	const folder = "https://app.example/api/files/pages/org-1/upload-1";

	test("lists an upload's sizes smaller than the original, then the original", () => {
		expect(pageImageSrcSet(`${folder}/2400.jpg`)).toBe(
			`${folder}/320.webp 320w, ${folder}/640.webp 640w, ${folder}/960.webp 960w, ${folder}/1600.webp 1600w, ${folder}/2400.jpg 2400w`,
		);
		expect(pageImageSrcSet(`${folder}/800.png`)).toBe(
			`${folder}/320.webp 320w, ${folder}/640.webp 640w, ${folder}/800.png 800w`,
		);
	});

	test("is null for a src without sizes", () => {
		for (const src of [
			"https://app.example/api/files/pages/org-1/legacy-upload.jpg",
			"https://cdn.example/photo.jpg",
			"/api/files/pages/org-1/upload-1/2400.jpg",
		])
			expect(pageImageSrcSet(src)).toBeNull();
	});
});
