import { describe, expect, it } from "bun:test";
import type { PuckAction, PuckApi } from "@puckeditor/core";
import {
	BLOCKS,
	type BlockNode,
	ownEntry,
	pageDocumentSchema,
} from "@sinwy/shared";
import {
	addableTypes,
	addHint,
	blockTitle,
	breadcrumb,
	canvasLabel,
	cloneBlock,
	deletedNotice,
	drawerGroups,
	labelWithin,
	listedPhotos,
	moveLabels,
	moveTarget,
	parentSelector,
	placementFor,
	ROOT_ZONE,
	readingOrder,
	refusedDropNotice,
	type Selector,
	selectionAfterRemove,
	stepInReadingOrder,
	zoneContent,
} from "../components/page-editor/block-actions";
import {
	noteDelete,
	splitDeleteEntry,
} from "../components/page-editor/delete-history";
import { blockActions } from "../components/page-editor/use-block-actions";

const block = (
	type: string,
	id: string,
	props: Record<string, unknown> = {},
): BlockNode => ({ type, props: { id, ...props } });

const section = () =>
	block("Section", "section-1", {
		items: [
			block("Heading", "heading-1", { text: "Find us" }),
			block("Columns", "columns-1", {
				column1: [block("Image", "image-1", { src: "/a.jpg" })],
				column2: [block("RichText", "text-1", { content: "<p>Hi</p>" })],
				column3: [],
				column4: [],
			}),
			block("Button", "button-1"),
		],
	});

const idsIn = (node: BlockNode): string[] => [
	node.props.id,
	...Object.values(node.props)
		.filter(Array.isArray)
		.flatMap((children) => (children as BlockNode[]).flatMap(idsIn)),
];

describe("cloneBlock", () => {
	it("gives the block and every nested block a fresh id", () => {
		const original = section();
		const copy = cloneBlock(original);
		const before = idsIn(original);
		const after = idsIn(copy);

		expect(after).toHaveLength(before.length);
		expect(new Set(after).size).toBe(after.length);
		for (const id of after) expect(before).not.toContain(id);
		expect(idsIn(original)).toEqual(before);
	});

	it("keeps every other prop", () => {
		const copy = cloneBlock(section());
		const columns = (copy.props["items"] as BlockNode[])[1];
		const image = (columns?.props["column1"] as BlockNode[])[0];
		expect(image?.props["src"]).toBe("/a.jpg");
		expect((copy.props["items"] as BlockNode[]).map((b) => b.type)).toEqual([
			"Heading",
			"Columns",
			"Button",
		]);
	});

	it("leaves a document that passes the schema next to the original", () => {
		const original = section();
		const result = pageDocumentSchema.safeParse({
			schemaVersion: 2,
			data: { root: { props: {} }, content: [original, cloneBlock(original)] },
		});
		expect(result.error?.issues).toBeUndefined();
	});
});

describe("moveTarget", () => {
	const content = [section(), block("Hero", "hero-1", { items: [] })];
	const items = { zone: "section-1:items", index: 0 };

	it("moves one step within the slot", () => {
		expect(moveTarget(content, items, 1)).toBe(1);
		expect(moveTarget(content, { ...items, index: 1 }, -1)).toBe(0);
		expect(moveTarget(content, { zone: ROOT_ZONE, index: 0 }, 1)).toBe(1);
	});

	it("does nothing at either end of the slot", () => {
		expect(moveTarget(content, items, -1)).toBeNull();
		expect(moveTarget(content, { ...items, index: 2 }, 1)).toBeNull();
		expect(moveTarget(content, { zone: ROOT_ZONE, index: 1 }, 1)).toBeNull();
	});

	it("counts the nested slot's blocks, not the page's", () => {
		const column = { zone: "columns-1:column1", index: 0 };
		expect(moveTarget(content, column, 1)).toBeNull();
		expect(zoneContent(content, "columns-1:column2")).toHaveLength(1);
	});

	it("finds nothing for an unknown zone or a prop that isn't a slot", () => {
		expect(zoneContent(content, "missing:items")).toBeUndefined();
		expect(zoneContent(content, "heading-1:text")).toBeUndefined();
	});
});

describe("moveLabels", () => {
	const photos = (phoneLayout: string) =>
		block("Photos", "photos-1", {
			phoneLayout,
			items: [block("Image", "image-a"), block("Image", "image-b")],
		});
	const page = (phoneLayout = "stack") => [
		block("Section", "section-1", {
			items: [
				block("Heading", "heading-1"),
				photos(phoneLayout),
				block("Columns", "columns-1", {
					column1: [block("Heading", "heading-2")],
					column2: [block("Heading", "heading-3")],
				}),
			],
		}),
		block("Hero", "hero-1", { items: [block("Heading", "heading-4")] }),
	];
	const photo = { zone: "photos-1:items", index: 1 };
	const labels = (zone: string) => moveLabels(page(), { zone, index: 0 }, 1280);

	it("keeps up and down for a top-level block", () => {
		expect(labels(ROOT_ZONE)).toEqual({
			axis: "vertical",
			back: "Move up",
			forward: "Move down",
		});
	});

	it("names the block a nested block moves within", () => {
		expect(labels("section-1:items")).toMatchObject({
			back: "Move up in section",
			forward: "Move down in section",
		});
		expect(labels("hero-1:items").back).toBe("Move up in hero");
		expect(labels("columns-1:column2")).toEqual({
			axis: "vertical",
			back: "Move up in column",
			forward: "Move down in column",
		});
	});

	it("moves a photo left and right in a row inside a section, whatever the section", () => {
		expect(moveLabels(page(), photo, 1280)).toEqual({
			axis: "horizontal",
			back: "Move photo left",
			forward: "Move photo right",
		});
	});

	it("follows the phone preview: up and down when the row stacks, left and right when it doesn't", () => {
		expect(moveLabels(page("stack"), photo, 375)).toEqual({
			axis: "vertical",
			back: "Move photo up",
			forward: "Move photo down",
		});
		expect(moveLabels(page("row"), photo, 375).axis).toBe("horizontal");
		expect(moveLabels(page("stack"), photo, 768).axis).toBe("horizontal");
		expect(moveLabels(page("stack"), photo, 639).axis).toBe("vertical");
		expect(moveLabels(page("stack"), photo, 640).axis).toBe("horizontal");
	});
});

describe("reading order", () => {
	const content = [
		section(),
		block("Section", "section-2", { items: [block("RichText", "text-2")] }),
	];
	const idAt = (selector: Selector | null) =>
		selector && zoneContent(content, selector.zone)?.[selector.index]?.props.id;
	const at = (id: string) =>
		readingOrder(content).find((selector) => idAt(selector) === id) ?? null;
	const step = (id: string | null, by: -1 | 1) =>
		idAt(stepInReadingOrder(content, id ? at(id) : null, by));

	it("lists each block before the blocks in its slots, depth first", () => {
		expect(readingOrder(content).map(idAt)).toEqual([
			"section-1",
			"heading-1",
			"columns-1",
			"image-1",
			"text-1",
			"button-1",
			"section-2",
			"text-2",
		]);
	});

	it("steps into, through and out of nested slots", () => {
		expect(step("section-1", 1)).toBe("heading-1");
		expect(step("columns-1", 1)).toBe("image-1");
		expect(step("text-1", 1)).toBe("button-1");
		expect(step("button-1", 1)).toBe("section-2");
		expect(step("section-2", -1)).toBe("button-1");
		expect(step("image-1", -1)).toBe("columns-1");
	});

	it("starts at the first or last block with nothing selected and stops at either end", () => {
		expect(step(null, 1)).toBe("section-1");
		expect(step(null, -1)).toBe("text-2");
		expect(step("section-1", -1)).toBeNull();
		expect(step("text-2", 1)).toBeNull();
	});

	it("skips the columns a Columns block doesn't show", () => {
		const columns = block("Columns", "columns-2", {
			count: "2",
			column1: [block("Image", "image-a")],
			column2: [],
			column3: [block("Image", "image-hidden")],
			column4: [],
		});
		const order = readingOrder([columns]).map(
			(selector) =>
				zoneContent([columns], selector.zone)?.[selector.index]?.props.id,
		);
		expect(order).toEqual(["columns-2", "image-a"]);
	});

	it("goes to the parent block, and to nothing at the top level", () => {
		expect(idAt(parentSelector(content, at("image-1") as Selector))).toBe(
			"columns-1",
		);
		expect(idAt(parentSelector(content, at("columns-1") as Selector))).toBe(
			"section-1",
		);
		expect(parentSelector(content, at("section-1") as Selector)).toBeNull();
	});
});

/** A stand-in for Puck's API over a fixed page that records what the actions dispatch. */
const fakePuck = (content: BlockNode[], selected: Selector | null) => {
	const dispatched: PuckAction[] = [];
	const puck = {
		appState: {
			data: { root: { props: {} }, content },
			ui: { itemSelector: selected },
		},
		selectedItem: selected
			? zoneContent(content, selected.zone)?.[selected.index]
			: null,
		dispatch: (action: PuckAction) => dispatched.push(action),
	};
	return {
		actions: blockActions(() => puck as unknown as PuckApi),
		dispatched,
	};
};

/** Puck records every dispatch but a `setUi`, and folds the ones made together into one history entry. */
const recorded = (actions: PuckAction[]) =>
	actions.filter(
		(action) => action.type !== "setUi" || action.recordHistory === true,
	);

describe("keyboard edits", () => {
	const content = () => [
		section(),
		block("Section", "section-2", { items: [] }),
	];

	it("deletes with one recorded dispatch, after clearing the selection", () => {
		const { actions, dispatched } = fakePuck(content(), {
			zone: ROOT_ZONE,
			index: 1,
		});
		actions.remove();
		expect(recorded(dispatched)).toEqual([
			{ type: "remove", zone: ROOT_ZONE, index: 1 },
		]);
		expect(dispatched[0]).toEqual({
			type: "setUi",
			ui: { itemSelector: null },
		});
	});

	it("moves with one recorded dispatch, the selection following the block", () => {
		const { actions, dispatched } = fakePuck(content(), {
			zone: ROOT_ZONE,
			index: 0,
		});
		actions.move(1);
		expect(recorded(dispatched)).toEqual([
			{
				type: "reorder",
				sourceIndex: 0,
				destinationIndex: 1,
				destinationZone: ROOT_ZONE,
			},
		]);
		expect(dispatched[0]).toEqual({
			type: "setUi",
			ui: { itemSelector: { zone: ROOT_ZONE, index: 1 } },
		});
	});

	it("dispatches nothing past the end of the slot or with nothing selected", () => {
		const last = fakePuck(content(), { zone: "section-1:items", index: 2 });
		last.actions.move(1);
		const none = fakePuck(content(), null);
		none.actions.remove();
		none.actions.move(-1);
		expect([...last.dispatched, ...none.dispatched]).toEqual([]);
	});

	it("Esc selects the parent, then deselects, without recording", () => {
		const nested = fakePuck(content(), { zone: "section-1:items", index: 1 });
		expect(nested.actions.escape()).toBe(true);
		const top = fakePuck(content(), { zone: ROOT_ZONE, index: 0 });
		expect(top.actions.escape()).toBe(true);
		expect(fakePuck(content(), null).actions.escape()).toBe(false);
		expect([...nested.dispatched, ...top.dispatched]).toEqual([
			{
				type: "setUi",
				ui: { itemSelector: { zone: ROOT_ZONE, index: 0 } },
			},
			{ type: "setUi", ui: { itemSelector: null } },
		]);
	});
});

describe("panel photos", () => {
	const image = (id: string, aspect = "wide") =>
		block("Image", id, { src: `/${id}.jpg`, alt: "", aspect });
	const page = (items: BlockNode[]) => [
		block("Section", "section-1", {
			items: [
				block("Heading", "heading-1", { text: "Gallery" }),
				block("Photos", "photos-1", { gap: "medium", items }),
			],
		}),
	];
	const photosAt = { zone: "section-1:items", index: 1 };

	it("adds an empty photo at the end in the row's shape, selected, in one edit", () => {
		const { actions, dispatched } = fakePuck(
			page([image("a"), image("b")]),
			photosAt,
		);
		const id = actions.addPhoto("photos-1");
		expect(id).toStartWith("Image-");
		const at = { zone: "photos-1:items", index: 2 };
		expect(dispatched).toEqual([
			{
				type: "insert",
				componentType: "Image",
				destinationZone: at.zone,
				destinationIndex: at.index,
				id: id as string,
			},
			{
				type: "replace",
				destinationZone: at.zone,
				destinationIndex: at.index,
				data: {
					type: "Image",
					props: expect.objectContaining({ id, src: "", aspect: "wide" }),
				},
				ui: { itemSelector: at },
			},
		]);
		const added = fakePuck(page([image("a"), image("b", "auto")]), photosAt);
		added.actions.addPhoto("photos-1");
		expect(added.dispatched[1]).toMatchObject({
			data: { props: { aspect: "square" } },
		});
	});

	it("refuses a block that isn't Photos and a Photos block at the limit", () => {
		const full = Array.from({ length: 8 }, (_, i) => image(`p${i}`));
		const { actions, dispatched } = fakePuck(page(full), photosAt);
		expect(actions.addPhoto("photos-1")).toBeNull();
		expect(actions.addPhoto("section-1")).toBeNull();
		expect(actions.addPhoto("missing")).toBeNull();
		expect(dispatched).toEqual([]);
	});

	it("removes a photo with one plain remove, but never the last one", () => {
		const two = fakePuck(page([image("a"), image("b")]), photosAt);
		two.actions.removePhoto("b");
		expect(two.dispatched).toEqual([
			{ type: "remove", zone: "photos-1:items", index: 1 },
		]);
		const one = fakePuck(page([image("a")]), photosAt);
		one.actions.removePhoto("a");
		one.actions.removePhoto("missing");
		expect(one.dispatched).toEqual([]);
	});

	it("selects the row before removing the selected photo, and only that one", () => {
		const b = { zone: "photos-1:items", index: 1 };
		const selectedB = fakePuck(page([image("a"), image("b")]), b);
		selectedB.actions.removePhoto("b");
		expect(selectedB.dispatched).toEqual([
			{ type: "setUi", ui: { itemSelector: photosAt } },
			{ type: "remove", zone: b.zone, index: b.index },
		]);
		const otherB = fakePuck(page([image("a"), image("b")]), b);
		otherB.actions.removePhoto("a");
		expect(otherB.dispatched).toEqual([
			{ type: "remove", zone: b.zone, index: 0 },
		]);
	});

	it("lists the selected Photos block, or the row of a selected photo with that photo current", () => {
		const content = [
			...page([image("a"), image("b")]),
			block("Section", "section-2", { items: [image("single")] }),
		];
		const photos = zoneContent(content, photosAt.zone)?.[
			photosAt.index
		] as BlockNode;
		const listed = (selected: Selector | null) =>
			listedPhotos(content, selected);
		expect(listed(photosAt)).toEqual({ photos, current: null });
		expect(listed({ zone: "photos-1:items", index: 1 })).toEqual({
			photos,
			current: "b",
		});
		expect(listed({ zone: "section-2:items", index: 0 })).toBeNull();
		expect(listed({ zone: "section-1:items", index: 0 })).toBeNull();
		expect(listed({ zone: ROOT_ZONE, index: 0 })).toBeNull();
		expect(listed(null)).toBeNull();
	});

	it("keeps the selection when the removed block was inside it, and follows a photo whose sibling went", () => {
		const content = [
			...page([image("a"), image("b"), image("c")]),
			block("Section", "section-2", { items: [] }),
		];
		const photo = (index: number) => ({ zone: "photos-1:items", index });
		const after = (selected: Selector | null, removed: Selector) =>
			selectionAfterRemove(content, selected, removed);
		expect(after(photo(1), photo(0))).toEqual(photo(0));
		expect(after(photo(0), photo(2))).toEqual(photo(0));
		expect(after(photo(1), photo(1))).toBeNull();
		expect(after(photosAt, photo(0))).toEqual(photosAt);
		expect(after({ zone: ROOT_ZONE, index: 0 }, photo(0))).toEqual({
			zone: ROOT_ZONE,
			index: 0,
		});
		expect(after(photosAt, photosAt)).toBeNull();
		expect(after(photo(1), photosAt)).toBeNull();
		expect(after(photosAt, { zone: "section-1:items", index: 0 })).toBeNull();
		expect(
			after({ zone: ROOT_ZONE, index: 1 }, { zone: ROOT_ZONE, index: 0 }),
		).toBeNull();
		expect(
			after({ zone: ROOT_ZONE, index: 0 }, { zone: ROOT_ZONE, index: 0 }),
		).toBeNull();
		expect(after(null, photo(0))).toBeNull();
	});
});

describe("canvas names", () => {
	const content = () => [
		section(),
		block("Section", "section-2", {
			items: [block("Heading", "heading-2", { text: "  " })],
		}),
	];

	it("names a block after the first Heading directly in its slots", () => {
		expect(blockTitle(section())).toBe("Find us");
		expect(blockTitle(content()[1] as BlockNode)).toBeNull();
		expect(blockTitle(block("Heading", "h", { text: "Find us" }))).toBeNull();
		const sample = block("Heading", "h", { text: "Heading" });
		expect(blockTitle(block("Section", "s", { items: [sample] }))).toBeNull();
	});

	it("labels a titled block, the blocks inside it, and untitled blocks", () => {
		const labels = ["section-1", "heading-1", "image-1", "section-2", "nope"];
		expect(labels.map((id) => canvasLabel(content(), id))).toEqual([
			"Section · Find us",
			"Heading in Find us",
			"Photo",
			"Section",
			null,
		]);
	});

	it("names a block from its known parent the way the canvas does", () => {
		const sampleTitled = block("Section", "section-3", {
			items: [block("Heading", "heading-3", { text: "Heading" })],
		});
		const page = [...content(), sampleTitled];
		const [titled, untitled] = page as [BlockNode, BlockNode];
		const cases: [BlockNode, BlockNode | null][] = [
			[titled, null],
			[(titled.props["items"] as BlockNode[])[0] as BlockNode, titled],
			[untitled, null],
			[(untitled.props["items"] as BlockNode[])[0] as BlockNode, untitled],
			[sampleTitled, null],
			[
				(sampleTitled.props["items"] as BlockNode[])[0] as BlockNode,
				sampleTitled,
			],
		];
		for (const [node, parent] of cases)
			expect(labelWithin(node, parent)).toBe(
				canvasLabel(page, node.props.id) as string,
			);
		expect(cases.map(([node, parent]) => labelWithin(node, parent))).toEqual([
			"Section · Find us",
			"Heading in Find us",
			"Section",
			"Heading",
			"Section",
			"Heading",
		]);
	});

	it("treats the root component as no parent", () => {
		const root = block("root", "root", { title: "Find us" });
		expect(labelWithin(section(), root)).toBe("Section · Find us");
		expect(labelWithin(block("Section", "s"), root)).toBe("Section");
	});

	it("explains a drop the zone refuses, pointing to the titled block around it", () => {
		expect(refusedDropNotice(content(), "heading-1", ROOT_ZONE)).toBe(
			"This Heading can't go there on its own, so it stayed in “Find us”. To move the whole section, click “Section · Find us” in the Heading's bar, then drag the section by ⠿ or use Move up and Move down.",
		);
		expect(refusedDropNotice(content(), "image-1", ROOT_ZONE)).toEndWith(
			"then drag the columns by ⠿ or use Move up in section and Move down in section.",
		);
		expect(refusedDropNotice(content(), "heading-2", ROOT_ZONE)).toStartWith(
			"This Heading can't go there on its own, so it stayed in its section.",
		);
		expect(refusedDropNotice(content(), "section-1", "section-2:items")).toBe(
			"This Section can't go there.",
		);
	});

	it("says nothing for a drop the zone takes", () => {
		expect(refusedDropNotice(content(), "section-1", ROOT_ZONE)).toBeNull();
		expect(
			refusedDropNotice(content(), "heading-1", "section-2:items"),
		).toBeNull();
	});
});

describe("breadcrumb", () => {
	const photos = (id: string) =>
		block("Photos", id, {
			items: [
				block("Image", `${id}-a`, { src: "/a.jpg" }),
				block("Image", `${id}-b`, { src: "" }),
			],
		});
	const content = () => [
		section(),
		block("Section", "gallery", { items: [photos("gallery-photos")] }),
		block("Section", "titled-gallery", {
			items: [
				block("Heading", "titled-gallery-title", { text: "Our salon" }),
				photos("titled-photos"),
			],
		}),
	];
	const crumbs = (id: string) => breadcrumb(content(), id);

	it("names a top-level block by itself", () => {
		expect(crumbs("section-1")).toEqual({
			parent: null,
			own: "Section · Find us",
			isPhotoSlot: false,
		});
		expect(crumbs("gallery")).toEqual({
			parent: null,
			own: "Section",
			isPhotoSlot: false,
		});
	});

	it("names a block inside a titled Section without the “in …” suffix", () => {
		expect(crumbs("heading-1")).toEqual({
			parent: "Section · Find us",
			own: "Heading",
			isPhotoSlot: false,
		});
		expect(crumbs("image-1")).toEqual({
			parent: "Columns in Find us",
			own: "Photo",
			isPhotoSlot: false,
		});
	});

	it("numbers a photo in Photos as the panel lists it", () => {
		expect(crumbs("gallery-photos-b")).toEqual({
			parent: "Photos",
			own: "Photo 2",
			isPhotoSlot: true,
		});
		expect(crumbs("titled-photos-a")).toEqual({
			parent: "Photos in Our salon",
			own: "Photo 1",
			isPhotoSlot: true,
		});
	});

	it("names Photos inside a Section", () => {
		expect(crumbs("gallery-photos")).toEqual({
			parent: "Section",
			own: "Photos",
			isPhotoSlot: false,
		});
		expect(crumbs("titled-photos")).toEqual({
			parent: "Section · Our salon",
			own: "Photos",
			isPhotoSlot: false,
		});
	});

	it("has nothing for an id that isn't on the page", () => {
		expect(crumbs("nope")).toBeNull();
	});
});

describe("deletedNotice", () => {
	const photos = (count: number) =>
		block("Photos", "photos-1", {
			items: Array.from({ length: count }, (_, i) =>
				block("Image", `photo-${i}`, { src: `/${i}.jpg` }),
			),
		});
	const salon = block("Section", "salon", {
		items: [
			block("Heading", "salon-heading", { text: "Inside the salon" }),
			photos(2),
		],
	});

	it("names a Section by its Heading and says what it held", () => {
		expect(deletedNotice([salon], salon)).toEqual({
			title: "Deleted Section · Inside the salon",
			description: "With 2 photos and 1 more block inside",
		});
		expect(deletedNotice([section()], section())).toEqual({
			title: "Deleted Section · Find us",
			description: "With 1 photo and 4 more blocks inside",
		});
	});

	it("counts the photos of a Photos block", () => {
		expect(deletedNotice([salon], photos(4))).toEqual({
			title: "Deleted Photos in Inside the salon",
			description: "With 4 photos",
		});
	});

	it("numbers a photo in a Photos block as the panel lists it", () => {
		const two = photos(2);
		expect(
			deletedNotice([two], (two.props["items"] as BlockNode[])[1] as BlockNode),
		).toEqual({
			title: "Deleted Photo 2",
		});
	});

	it("gives a single block a title and no description", () => {
		const hours = block("Heading", "hours", { text: "Opening hours" });
		const findUs = section();
		findUs.props["items"] = [...(findUs.props["items"] as BlockNode[]), hours];
		expect(deletedNotice([findUs], hours)).toEqual({
			title: "Deleted Heading in Find us",
		});
		const text = block("RichText", "text-9");
		expect(deletedNotice([text], text)).toEqual({ title: "Deleted Text" });
	});

	it("names the Heading that titles its section by its own text", () => {
		const title = block("Heading", "heading-1", { text: "Find us" });
		expect(deletedNotice([section()], title)).toEqual({
			title: "Deleted Heading · Find us",
		});
	});

	it("names a Section with no Heading by its label and counts its blocks", () => {
		const bare = block("Section", "bare", {
			items: [block("RichText", "a"), block("Button", "b")],
		});
		expect(deletedNotice([bare], bare)).toEqual({
			title: "Deleted Section",
			description: "With 2 blocks inside",
		});
	});
});

describe("undo and redo", () => {
	/** Puck's history over two data states, with the latest edit recorded or still waiting for its 250 ms. */
	const fakeHistory = (pending: boolean) => {
		const saved = { root: { props: {} }, content: [] as BlockNode[] };
		const edited = { root: { props: {} }, content: [section()] };
		const travels: string[] = [];
		const history = {
			histories: [{ state: { data: saved } }],
			index: 0,
			back: () => travels.push(`back from ${history.index}`),
			forward: () => travels.push(`forward from ${history.index}`),
		};
		const record = () => {
			history.histories.push({ state: { data: edited } });
			history.index = 1;
		};
		if (!pending) record();
		const puck = { appState: { data: edited }, history };
		return {
			actions: blockActions(() => puck as unknown as PuckApi),
			record,
			travels,
		};
	};

	it("travels at once when the last edit is recorded", () => {
		const { actions, travels } = fakeHistory(false);
		expect(actions.historyPending()).toBe(false);
		void actions.undo();
		void actions.redo();
		expect(travels).toEqual(["back from 1", "forward from 1"]);
	});

	it("waits for the last edit to be recorded, so undo reverts that edit", async () => {
		const { actions, record, travels } = fakeHistory(true);
		expect(actions.historyPending()).toBe(true);
		const undone = actions.undo();
		expect(travels).toEqual([]);
		setTimeout(record, 120);
		await undone;
		expect(travels).toEqual(["back from 1"]);
	});
});

describe("splitDeleteEntry", () => {
	const page = (...content: BlockNode[]) => ({
		root: { props: {} },
		content,
	});
	const saved = page(block("Heading", "heading-1", { text: "Find us" }));
	const edited = page(block("Heading", "heading-1", { text: "Where to" }));
	const deleted = page();
	const ui = (selected: string) => ({ selected });

	/** Puck's history after a delete, the edit before it recorded on its own or sharing the delete's entry. */
	const afterDelete = (editRecorded: boolean) => {
		const set: { id: string; state: { data: unknown; ui: unknown } }[][] = [];
		const history = {
			histories: [
				{ id: "h0", state: { data: saved, ui: ui("start") } },
				...(editRecorded
					? [{ id: "h1", state: { data: edited, ui: ui("edit") } }]
					: []),
			],
			index: editRecorded ? 1 : 0,
			setHistories: (next: (typeof set)[number]) => set.push(next),
		};
		const puck = { appState: { data: deleted, ui: ui("now") }, history };
		const record = () => {
			history.histories.push({
				id: "h-delete",
				state: { data: deleted, ui: ui("delete") },
			});
			history.index = history.histories.length - 1;
		};
		noteDelete({ data: edited, ui: ui("before") } as never, deleted as never);
		return {
			split: () => splitDeleteEntry(puck as unknown as PuckApi),
			puck,
			record,
			set,
		};
	};

	it("gives the edit just before a delete its own entry, keeping the page and today's UI", () => {
		const { split, record, set } = afterDelete(false);
		record();
		split();
		expect(set).toEqual([
			[
				{ id: "h0", state: { data: saved, ui: ui("start") } },
				{ id: "h-delete-before", state: { data: edited, ui: ui("before") } },
				{ id: "h-delete", state: { data: deleted, ui: ui("now") } },
			],
		]);
		split();
		expect(set).toHaveLength(1);
	});

	it("waits for the delete to be recorded", () => {
		const { split, record, set } = afterDelete(false);
		split();
		expect(set).toHaveLength(0);
		record();
		split();
		expect(set).toHaveLength(1);
	});

	it("leaves a delete alone that has an entry of its own", () => {
		const { split, record, set } = afterDelete(true);
		record();
		split();
		expect(set).toHaveLength(0);
	});

	it("gives up once the page changes again before the delete is recorded", () => {
		const { split, puck, record, set } = afterDelete(false);
		puck.appState.data = page(block("Heading", "heading-2"));
		split();
		record();
		split();
		expect(set).toHaveLength(0);
	});
});

describe("placementFor", () => {
	const page = (): BlockNode[] => [
		block("Section", "s1", {
			items: [
				block("RichText", "text-1"),
				block("Image", "image-1"),
				block("Photos", "photos-1", {
					items: [block("Image", "photo-1"), block("Image", "photo-2")],
				}),
			],
		}),
		block("Section", "s2", { items: [] }),
	];

	it("puts a block right after the selected one in the same slot", () => {
		expect(
			placementFor(page(), "Image", { zone: "s1:items", index: 0 }),
		).toEqual({ zone: "s1:items", index: 1 });
		expect(
			placementFor(page(), "Heading", { zone: "s1:items", index: 1 }),
		).toEqual({ zone: "s1:items", index: 2 });
	});

	it("walks up to the closest ancestor slot that takes the type", () => {
		expect(
			placementFor(page(), "Heading", { zone: "photos-1:items", index: 0 }),
		).toEqual({ zone: "s1:items", index: 3 });
		expect(
			placementFor(page(), "Hero", { zone: "s1:items", index: 1 }),
		).toEqual({ zone: ROOT_ZONE, index: 1 });
	});

	it("fills the selected block's own slot when it takes the type", () => {
		expect(
			placementFor(page(), "Image", { zone: ROOT_ZONE, index: 1 }),
		).toEqual({ zone: "s2:items", index: 0 });
		expect(
			placementFor(page(), "Image", { zone: "s1:items", index: 2 }),
		).toEqual({ zone: "photos-1:items", index: 2 });
		expect(
			placementFor(page(), "Heading", { zone: "s1:items", index: 2 }),
		).toEqual({ zone: "s1:items", index: 3 });
	});

	it("goes to the end of the page with nothing selected", () => {
		expect(placementFor(page(), "Hero", null)).toEqual({
			zone: ROOT_ZONE,
			index: 2,
		});
		expect(placementFor([], "Hero", null)).toEqual({
			zone: ROOT_ZONE,
			index: 0,
		});
	});

	it("goes to the end of the page when no slot takes the type", () => {
		expect(
			placementFor(page(), "Unknown", { zone: "s1:items", index: 1 }),
		).toEqual({ zone: ROOT_ZONE, index: 2 });
	});

	it("wraps a block the top level refuses in a new Section", () => {
		expect(placementFor(page(), "Image", null)).toEqual({
			zone: "s2:items",
			index: 0,
		});
		const withHero = [block("Hero", "hero-1", { items: [] }), ...page()];
		expect(
			placementFor(withHero, "Image", { zone: ROOT_ZONE, index: 0 }),
		).toEqual({ zone: ROOT_ZONE, index: 1, wrap: true });
		expect(
			placementFor([block("Hero", "hero-1", { items: [] })], "Image", null),
		).toEqual({ zone: ROOT_ZONE, index: 1, wrap: true });
	});

	it("nothing selected goes into last Section", () => {
		expect(placementFor(page(), "Photos", null)).toEqual({
			zone: "s2:items",
			index: 0,
		});
		expect(placementFor(page(), "Columns", null)).toEqual({
			zone: "s2:items",
			index: 0,
		});
		expect(placementFor(page(), "Hero", null)).toEqual({
			zone: ROOT_ZONE,
			index: 2,
		});
	});
});

describe("addHint", () => {
	const page = (): BlockNode[] => [
		block("Section", "s1", {
			items: [
				block("Heading", "h1", { text: "About the salon" }),
				block("Columns", "columns-1", {
					column1: [],
					column2: [],
					column3: [],
					column4: [],
				}),
				block("Photos", "photos-1", { items: [block("Image", "photo-1")] }),
			],
		}),
		block("Section", "s2", { items: [] }),
		block("Hero", "hero-1", { items: [] }),
	];
	const types = addableTypes(drawerGroups(["premium-blocks"]));
	const drag = " You can also drag a block onto the page.";
	const selections: [string, Selector | null][] = [
		["nothing", null],
		["a titled Section", { zone: ROOT_ZONE, index: 0 }],
		["an untitled Section", { zone: ROOT_ZONE, index: 1 }],
		["a Hero", { zone: ROOT_ZONE, index: 2 }],
		["a content block in a Section", { zone: "s1:items", index: 0 }],
		["Columns", { zone: "s1:items", index: 1 }],
		["Photos", { zone: "s1:items", index: 2 }],
		["an Image in Photos", { zone: "photos-1:items", index: 0 }],
	];

	const named = (content: BlockNode[], block: BlockNode) => {
		const label = canvasLabel(content, block.props.id);
		return label === ownEntry(BLOCKS, block.type)?.label
			? `the ${label}`
			: `“${label}”`;
	};
	/** The ways the hint may name where a block lands, worked out from the placement alone. */
	const landing = (
		content: BlockNode[],
		type: string,
		selected: Selector | null,
	) => {
		const placement = placementFor(content, type, selected);
		const item =
			selected && zoneContent(content, selected.zone)?.[selected.index];
		if (!item) {
			if (placement.zone !== ROOT_ZONE) {
				const parentId = placement.zone.slice(
					0,
					placement.zone.lastIndexOf(":"),
				);
				const parent = zoneContent(content, ROOT_ZONE)?.find(
					(b) => b.props.id === parentId,
				);
				if (parent) return [`at the end of ${named(content, parent)}`];
			}
			return ["at the end of the page"];
		}
		if (placement.zone.startsWith(`${item.props.id}:`))
			return [`at the end of ${named(content, item)}`];
		const before = zoneContent(content, placement.zone)?.[placement.index - 1];
		if (!before) return ["at the end of the page"];
		const after = `after ${named(content, before)}`;
		return before === item ? [after, "after it"] : [after];
	};

	it("names every destination Add reaches, and no other", () => {
		for (const [, selected] of selections) {
			const hint = addHint(page(), selected, types);
			const landings = new Map(
				types
					.map((type) => landing(page(), type, selected))
					.map((ways) => [ways.join("|"), ways]),
			);
			for (const ways of landings.values())
				expect(ways.some((way) => hint.includes(way))).toBe(true);
			expect(hint.split(", or ")).toHaveLength(landings.size);
		}
	});

	it("words each selection's hint, naming blocks as the canvas does", () => {
		const hints = Object.fromEntries(
			selections.map(([what, selected]) => [
				what,
				addHint(page(), selected, types),
			]),
		);
		expect(Object.values(hints).every((hint) => hint.endsWith(drag))).toBe(
			true,
		);
		expect(
			Object.fromEntries(
				Object.entries(hints).map(([what, hint]) => [
					what,
					hint.replace(drag, ""),
				]),
			),
		).toEqual({
			nothing:
				"Add puts a block at the end of the Section, or at the end of the page if it can't go there.",
			"a titled Section":
				"Add puts a block at the end of “Section · About the salon”, or after it if the block can't go inside.",
			"an untitled Section":
				"Add puts a block at the end of the Section, or after it if the block can't go inside.",
			"a Hero":
				"Add puts a block at the end of the Hero, or after it if the block can't go inside.",
			"a content block in a Section":
				"Add puts a block after “Heading in About the salon”, or after “Section · About the salon” if it can't go there.",
			Columns:
				"Add puts a block at the end of “Columns in About the salon”, or after it if the block can't go inside, or after “Section · About the salon” if it can't go there.",
			Photos:
				"Add puts a block at the end of “Photos in About the salon”, or after it if the block can't go inside, or after “Section · About the salon” if it can't go there.",
			"an Image in Photos":
				"Add puts a block after the Photo, or after “Photos in About the salon” if it can't go there, or after “Section · About the salon” if it can't go there.",
		});
	});

	it("leaves out the types the plan can't add", () => {
		const heading = { zone: "s1:items", index: 0 };
		expect(addableTypes(drawerGroups([]))).not.toContain("Booking");
		expect(addHint(page(), heading, ["Heading", "Booking"])).toContain(
			"after “Section · About the salon”",
		);
		const unlocked = addableTypes(drawerGroups([])).filter((type) =>
			["Heading", "Booking"].includes(type),
		);
		expect(addHint(page(), heading, unlocked)).toBe(
			`Add puts a block after “Heading in About the salon”.${drag}`,
		);
		expect(addHint(page(), heading, [])).toBe("");
	});
});

describe("drawerGroups", () => {
	const tiles = (features: Parameters<typeof drawerGroups>[0]) =>
		drawerGroups(features).flatMap((group) => group.tiles);

	it("lists Ready-made, Content and Layout in that order", () => {
		expect(drawerGroups([]).map((group) => group.title)).toEqual([
			"Ready-made",
			"Content",
			"Layout",
		]);
		expect(drawerGroups([])[0]?.tiles.map((tile) => tile.type)).toEqual([
			"Hero",
			"Services",
			"Photos",
			"Booking",
		]);
	});

	it("locks a block whose feature the plan lacks", () => {
		const booking = tiles([]).find((tile) => tile.type === "Booking");
		expect(booking?.lockedBy).toBe("premium-blocks");
		expect(tiles([]).filter((tile) => tile.lockedBy)).toHaveLength(1);
	});

	it("unlocks it once the plan has the feature", () => {
		expect(tiles(["premium-blocks"]).every((tile) => !tile.lockedBy)).toBe(
			true,
		);
	});
});
