import type { BrowserContext, Locator, Page } from "@playwright/test";
import type { PageDetailDto } from "@sinwy/shared";
import {
	type Block,
	drag,
	type Editor,
	editorFor,
	expect,
	heading,
	outline,
	press,
	richText,
	section,
	test,
} from "./editor-fixtures";

const twoSections = () => [
	section("first", [heading("first-title", "First part")]),
	section("second", [heading("second-title", "Second part")]),
];

const photoBlock = (id: string, src: string): Block => ({
	type: "Image",
	props: { id, src, alt: "", aspect: "square" },
});

/** A titled Section with a Photo, then an untitled Section holding Photos with a filled and an empty slot. */
const clickPage = () => [
	section("intro", [
		heading("intro-title", "Welcome in"),
		photoBlock("intro-photo", "/logo512.png"),
	]),
	section("gallery", [
		{
			type: "Photos",
			props: {
				id: "gallery-photos",
				gap: "medium",
				phoneLayout: "stack",
				items: [
					photoBlock("gallery-1", "/logo512.png"),
					photoBlock("gallery-2", ""),
				],
			},
		},
	]),
];

type Box = { x: number; y: number; width: number; height: number };

const box = async (locator: Locator) => {
	const found = await locator.boundingBox();
	if (!found) throw new Error(`${locator} has no box`);
	return found;
};

/** Whether an element shows its whole text, untruncated. */
const whole = (locator: Locator) =>
	locator.evaluate((el) => el.scrollWidth <= el.clientWidth);

const overlaps = (a: Box, b: Box) =>
	a.x < b.x + b.width &&
	b.x < a.x + a.width &&
	a.y < b.y + b.height &&
	b.y < a.y + a.height;

/**
 * Whether the toast sits centred in the canvas column: below the header, between the Blocks and Block settings
 * panels, and above the window's bottom edge.
 */
const overCanvas = async (editor: Editor, toast: Locator) => {
	const [shown, drawer, settings, header] = await Promise.all([
		box(toast),
		box(editor.drawer),
		box(editor.settings),
		box(editor.page.getByRole("banner")),
	]);
	const left = drawer.x + drawer.width;
	const windowHeight = editor.page.viewportSize()?.height ?? 0;
	return (
		shown.x >= left &&
		shown.x + shown.width <= settings.x &&
		Math.abs(shown.x + shown.width / 2 - (left + settings.x) / 2) <= 1 &&
		shown.y >= header.y + header.height &&
		shown.y + shown.height <= windowHeight
	);
};

/** Whether `bar` sits inside `block`, 8px in from its top and right edges. */
const inCorner = (bar: Box, block: Box) =>
	Math.abs(bar.y - (block.y + 8)) <= 1 &&
	Math.abs(bar.x + bar.width - (block.x + block.width - 8)) <= 1 &&
	bar.x >= block.x &&
	bar.y + bar.height <= block.y + block.height;

const welcome = () => [section("intro", [heading("title", "Welcome")])];

const titleSaved = async (
	pages: { saved: (pageId: string) => Promise<Block[]> },
	pageId: string,
) => {
	const [intro] = await pages.saved(pageId);
	const [title] = (intro?.props["items"] ?? []) as Block[];
	return title?.props["text"];
};

const editTitle = async (editor: Editor, text: string) => {
	await editor.block("title").click();
	await editor.settings.getByLabel("Text", { exact: true }).fill(text);
};

const conflictBanner = (editor: Editor) =>
	editor.page.getByRole("alert").filter({ hasText: "saved somewhere else" });

test.describe("on Professional", () => {
	test("click-to-add places the block where the hint says and scrolls to it", async ({
		page,
		pages,
		editor,
	}) => {
		const filler = Array.from({ length: 12 }, (_, n) =>
			section(`filler-${n}`, [
				heading(`filler-${n}-title`, `Filler ${n}`),
				heading(`filler-${n}-more`, `More filler ${n}`),
			]),
		);
		const pageId = await pages.create([
			section("intro", [heading("welcome", "Welcome in")]),
			...filler,
			section("find-us", [heading("find-us-title", "Find us")]),
		]);
		await editor.open(pageId);
		const orDrag = " You can also drag a block onto the page.";
		const hint = editor.drawer.getByText("Add puts a block");
		const add = (label: string) =>
			editor.drawer
				.getByRole("button", { name: `Add ${label}`, exact: true })
				.last()
				.click();
		await expect(hint).toHaveText(
			`Add puts a block at the end of “Section · Find us”, or at the end of the page if it can't go there.${orDrag}`,
		);

		await editor.select("intro");
		await expect(hint).toHaveText(
			`Add puts a block at the end of “Section · Welcome in”, or after it if the block can't go inside.${orDrag}`,
		);
		await add("Photos");
		await expect(editor.selected).toHaveText("Photos");
		await editor.select("intro");
		await add("Hero");
		await expect(editor.selected).toHaveText("Hero");

		await editor.block("welcome").click();
		await expect(editor.selected).toHaveText("Heading");
		await expect(hint).toHaveText(
			`Add puts a block after “Heading in Welcome in”, or after “Section · Welcome in” if it can't go there.${orDrag}`,
		);
		await add("Photo");
		await expect(editor.selected).toHaveText("Photo");

		await page.keyboard.press("Escape");
		await page.keyboard.press("Escape");
		await expect(editor.selected).toBeHidden();
		await expect(hint).toHaveText(
			`Add puts a block at the end of “Section · Find us”, or at the end of the page if it can't go there.${orDrag}`,
		);
		await expect(editor.canvas.getByText("Find us")).not.toBeInViewport();
		await add("Booking");
		await expect(editor.selected).toHaveText("Booking");
		await expect(
			editor.canvas.getByText("Book online", { exact: true }),
		).toBeInViewport();

		await editor.save();
		const saved = await pages.saved(pageId);
		expect(outline(saved)).toEqual([
			{
				Section: [
					"Heading",
					"Image",
					expect.objectContaining({ Photos: expect.any(Array) }),
				],
			},
			{ Hero: ["Heading", "RichText", "Button"] },
			...filler.map(() => ({ Section: ["Heading", "Heading"] })),
			{ Section: ["Heading"] },
			"Booking",
		]);
	});

	test("a drawer card dropped at the page end lands last, and a block moves by its handle", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(twoSections());
		await editor.open(pageId);

		const zone = await editor.rootZone.boundingBox();
		if (!zone) throw new Error("No root zone");
		await drag(page, editor.drawer.getByTestId("drawer-item:Services"), {
			x: zone.x + zone.width / 2,
			y: zone.y + zone.height - 20,
		});
		await expect(editor.canvas.getByText("Our services")).toBeVisible();

		await editor.select("second");
		await expect(editor.selected).toHaveText("Section");
		const handle = editor.canvas.locator("[data-puck-drag-handle]");
		await expect(handle).toHaveCount(1);
		const first = await editor.block("first").boundingBox();
		if (!first) throw new Error("No first section");
		await drag(page, handle, {
			x: first.x + first.width / 2,
			y: first.y + first.height / 4,
		});
		await expect(
			editor.canvas.locator(
				'[data-puck-component="second"] ~ [data-puck-component="first"]',
			),
		).toHaveCount(1);

		await editor.save();
		const saved = await pages.saved(pageId);
		expect(saved.map((block) => block.props.id).slice(0, 2)).toEqual([
			"second",
			"first",
		]);
		expect(outline(saved)).toEqual([
			{ Section: ["Heading"] },
			{ Section: ["Heading"] },
			"Services",
		]);
	});

	test("a field edit undoes and redoes on the phone view and survives save and reload", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(twoSections());
		await editor.open(pageId);
		const title = editor.block("first-title");

		await title.click();
		await editor.select("second");
		await expect(editor.button("Undo")).toBeDisabled();
		await expect(editor.status).toHaveText("Saved");

		await title.click();
		await editor.settings
			.getByLabel("Text", { exact: true })
			.fill("Welcome to the salon");
		await expect(title).toHaveText("Welcome to the salon");

		const phone = editor.button("Phone");
		await phone.click();
		await expect(phone).toHaveAttribute("aria-pressed", "true");

		await editor.button("Undo").click();
		await expect(title).toHaveText("First part");
		await editor.button("Redo").click();
		await expect(title).toHaveText("Welcome to the salon");

		await editor.block("second-title").click();
		await page.keyboard.press("ControlOrMeta+z");
		await expect(title).toHaveText("First part");
		await page.keyboard.press("ControlOrMeta+Shift+z");
		await expect(title).toHaveText("Welcome to the salon");
		await expect(phone).toHaveAttribute("aria-pressed", "true");

		await editor.save();
		await page.reload();
		await expect(editor.block("first-title")).toHaveText(
			"Welcome to the salon",
		);
		await expect(editor.status).toHaveText("Saved");
		const [first] = await pages.saved(pageId);
		const [saved] = (first?.props["items"] ?? []) as Block[];
		expect(saved?.props["text"]).toBe("Welcome to the salon");
	});

	test("the keyboard selects, moves, deletes, undoes and saves", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(twoSections());
		await editor.open(pageId);

		await editor.block("first-title").click();
		await expect(editor.selected).toHaveText("Heading");
		await page.keyboard.press("Escape");
		await expect(editor.selected).toHaveText("Section");
		await page.keyboard.press("ArrowDown");
		await expect(editor.selected).toHaveText("Heading");
		await page.keyboard.press("Escape");
		await expect(editor.selected).toHaveText("Section");

		await page.keyboard.press("Delete");
		await expect(editor.block("first")).toHaveCount(0);
		// Puck records the delete 250 ms after it; an undo pressed at once waits for that
		await page.keyboard.press("ControlOrMeta+z");
		await expect(editor.block("first")).toBeVisible();

		await editor.block("first-title").click();
		await page.keyboard.press("Escape");
		await page.keyboard.press("Alt+ArrowDown");
		await editor.save();
		const saved = await pages.saved(pageId);
		expect(saved.map((block) => block.props.id)).toEqual(["second", "first"]);
	});

	test("a save refused for a newer version stops autosave and keeps the edits", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(twoSections());
		await editor.open(pageId);
		await pages.saveElsewhere(pageId, [
			section("elsewhere", [heading("elsewhere-title", "From another tab")]),
		]);

		const title = editor.block("first-title");
		await title.click();
		const textField = editor.settings.getByLabel("Text", { exact: true });
		await textField.fill("Welcome to the salon");
		await expect(conflictBanner(editor)).toBeVisible();
		await expect(editor.status).toHaveText("Not saved");

		let puts = 0;
		page.on("request", (request) => {
			if (request.method() === "PUT") puts += 1;
		});
		await textField.fill("Welcome to the salon today");
		await page.keyboard.press("ControlOrMeta+s");
		await page.waitForTimeout(1500);
		expect(puts).toBe(0);
		await expect(title).toHaveText("Welcome to the salon today");
		const [saved] = await pages.saved(pageId);
		expect(saved?.props.id).toBe("elsewhere");
	});
});

test.describe("deleting", () => {
	test.use({ seed: "deleting" });

	const photo = (id: string): Block => ({
		type: "Image",
		props: { id, src: "", alt: "", aspect: "square" },
	});
	const salonPage = () => [
		section("salon", [
			heading("salon-title", "Inside the salon"),
			{
				type: "Photos",
				props: {
					id: "salon-photos",
					gap: "medium",
					phoneLayout: "stack",
					items: [photo("photo-1"), photo("photo-2")],
				},
			},
		]),
		section("find", [heading("find-title", "Find us")]),
	];
	const savedIds = async (
		pages: { saved: (pageId: string) => Promise<Block[]> },
		pageId: string,
	) => (await pages.saved(pageId)).map((block) => block.props.id);

	const expectSalonToast = async (editor: Editor) => {
		await expect(editor.deleteToast).toContainText(
			"Deleted Section · Inside the salon",
		);
		await expect(editor.deleteToast).toContainText(
			"With 2 photos and 1 more block inside",
		);
	};

	test("Undo in the toast brings back a deleted section with its photos, and the restore saves", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(salonPage());
		await editor.open(pageId);
		const before = await pages.saved(pageId);

		await editor.select("salon");
		await editor.barMenu.click();
		await editor.barAction("Delete").click();
		await expect(editor.block("salon")).toHaveCount(0);
		await expectSalonToast(editor);
		await expect.poll(() => savedIds(pages, pageId)).toEqual(["find"]);

		await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
		await expect(editor.deleteToast).toHaveCount(0);
		await expect(editor.block("photo-2")).toBeVisible();
		await expect.poll(() => pages.saved(pageId)).toEqual(before);
	});

	test("the toast opens over the canvas, and Select parent block beside it works and keeps it open", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("intro", [
				heading("intro-title", "Welcome in"),
				photoBlock("intro-photo", "/logo512.png"),
				photoBlock("spare-photo", "/logo512.png"),
			]),
		]);
		await editor.open(pageId);

		await editor.block("spare-photo").click();
		await editor.settings
			.getByRole("button", { name: "Delete", exact: true })
			.click();
		await expect(editor.deleteToast).toContainText("Deleted Photo");
		await expect.poll(() => overCanvas(editor, editor.deleteToast)).toBe(true);

		await editor.block("intro-photo").click();
		await expect(editor.selected).toHaveText("Photo");
		await editor.button("Select parent block").click();
		await expect(editor.selected).toHaveText("Section");
		await expect(editor.deleteToast).toBeVisible();
		expect(await overCanvas(editor, editor.deleteToast)).toBe(true);
	});

	test("the settings panel, the Layers row and the Delete key show the same toast", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(salonPage());
		await editor.open(pageId);
		const undo = async () => {
			await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
			await expect(editor.block("salon")).toBeVisible();
		};

		await editor.select("salon");
		await editor.settings
			.getByRole("button", { name: "Delete", exact: true })
			.click();
		await expectSalonToast(editor);
		await undo();

		await editor.select("find");
		await expect(editor.selected).toHaveText("Section");
		await editor.deleteLayer(0);
		await expect(editor.block("salon")).toHaveCount(0);
		await expectSalonToast(editor);
		await expect(
			editor.settings.getByText("Select a block on the page"),
		).toBeVisible();
		await undo();

		await editor.select("salon");
		await page.keyboard.press("Delete");
		await expectSalonToast(editor);
		await undo();

		await editor.block("find-title").click();
		await page.keyboard.press("Delete");
		await expect(editor.deleteToast).toHaveText(/^Deleted Heading · Find us/);
		await expect(editor.deleteToast).not.toContainText("With ");
	});

	test("the toast closes on the next edit and on Ctrl+Z, so its Undo never takes back anything else", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(salonPage());
		await editor.open(pageId);

		await editor.select("salon");
		await page.keyboard.press("Delete");
		await expect(editor.deleteToast).toBeVisible();
		await editor.block("find-title").click();
		await editor.settings
			.getByLabel("Text", { exact: true })
			.fill("Where to find us");
		await expect(editor.deleteToast).toHaveCount(0);
		// an edit and a delete less than 250 ms apart are one undo step
		await expect
			.poll(async () => JSON.stringify(await pages.saved(pageId)))
			.toContain("Where to find us");

		await editor.select("find");
		await page.keyboard.press("Delete");
		await expect(editor.deleteToast).toBeVisible();
		await page.keyboard.press("ControlOrMeta+z");
		await expect(editor.deleteToast).toHaveCount(0);
		await expect(editor.block("find")).toHaveCount(1);
		await expect(editor.block("find-title")).toHaveText("Where to find us");
	});

	test("an edit just before a delete keeps its own undo step, so toast Undo brings the block back edited", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(salonPage());
		await editor.open(pageId);

		await editor.block("find-title").click();
		await editor.settings
			.getByLabel("Text", { exact: true })
			.fill("Where to find us");
		await editor.settings
			.getByRole("button", { name: "Delete", exact: true })
			.click();
		await expect(editor.block("find-title")).toHaveCount(0);

		await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
		await expect(editor.block("find-title")).toHaveText("Where to find us");
		await expect
			.poll(async () => JSON.stringify(await pages.saved(pageId)))
			.toContain("Where to find us");
		await page.keyboard.press("ControlOrMeta+z");
		await expect(editor.block("find-title")).toHaveText("Find us");
	});
});

test.describe("rich text", () => {
	test.use({ seed: "richText" });

	const textPage = () => [
		section("texts", [richText("alpha", "Alpha"), richText("bravo", "Bravo")]),
		section("end", [heading("end-title", "The end")]),
	];
	const savedContent = async (
		pages: { saved: (pageId: string) => Promise<Block[]> },
		pageId: string,
	) => {
		const [texts] = await pages.saved(pageId);
		return ((texts?.props["items"] ?? []) as Block[]).map(
			(block) => block.props["content"],
		);
	};

	test("selecting Text blocks records nothing, so each Undo takes back one edit", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(textPage());
		await editor.open(pageId);
		const alpha = editor.block("alpha");
		const bravo = editor.block("bravo");

		await alpha.click();
		await editor.typeRichText(" one");
		await expect(editor.status).toHaveText("Saved");
		await bravo.click();
		await alpha.click();
		await editor.typeRichText(" two");
		await expect(alpha).toHaveText("Alpha one two");
		await expect(editor.status).toHaveText("Saved");

		await editor.button("Phone").click();
		await bravo.click();
		// Bravo's action bar covers the middle of Alpha on the phone view
		await editor.select("alpha");
		await expect(editor.selected).toHaveText("Text");
		await editor.select("texts");

		await page.keyboard.press("ControlOrMeta+z");
		await expect(alpha).toHaveText("Alpha one");
		await editor.button("Undo").click();
		await expect(alpha).toHaveText("Alpha");
		await expect(editor.button("Undo")).toBeDisabled();
		await expect(bravo).toHaveText("Bravo");
		await expect
			.poll(() => savedContent(pages, pageId))
			.toEqual(["<p>Alpha</p>", "<p>Bravo</p>"]);
	});

	test("clicking an edited Text block after a delete keeps the toast, and its Undo keeps the edit", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(textPage());
		await editor.open(pageId);
		const alpha = editor.block("alpha");

		await alpha.click();
		await editor.typeRichText(" edited");
		await expect(editor.status).toHaveText("Saved");
		await editor.select("end");
		await editor.button("Delete").click();
		await expect(editor.deleteToast).toBeVisible();

		await alpha.click();
		await expect(editor.settings.getByRole("textbox")).toHaveText(
			"Alpha edited",
		);
		await expect(editor.status).toHaveText("Saved");
		await expect(editor.deleteToast).toBeVisible();
		await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
		await expect(editor.block("end-title")).toHaveText("The end");
		await expect(alpha).toHaveText("Alpha edited");
		await expect.poll(async () => (await pages.saved(pageId)).length).toBe(2);
		expect(await savedContent(pages, pageId)).toEqual([
			"<p>Alpha edited</p>",
			"<p>Bravo</p>",
		]);
	});

	test("typing straight after selecting a Text block lands every key in one undo step", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(textPage());
		await editor.open(pageId);
		const alpha = editor.block("alpha");
		const bravo = editor.block("bravo");

		await bravo.click();
		await editor.typeRichText(" first");
		await expect(editor.status).toHaveText("Saved");

		await alpha.click();
		await editor.typeRichText(" quick brown fox");
		await expect(alpha).toHaveText("Alpha quick brown fox");
		await editor.select("texts");
		await page.keyboard.press("ControlOrMeta+z");
		await expect(alpha).toHaveText("Alpha");
		await expect(bravo).toHaveText("Bravo first");
		await page.keyboard.press("ControlOrMeta+z");
		await expect(bravo).toHaveText("Bravo");
		await expect(editor.button("Undo")).toBeDisabled();
	});
});

test.describe("clicking", () => {
	test.use({ seed: "clicks" });

	test("a press released just as a drag would start selects the Photo and records nothing", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);
		const announced = await editor.recordAnnouncements();

		for (let n = 0; n < 5; n++) {
			await editor.select("intro-title");
			await expect(editor.selected).toHaveText("Heading");
			await press(page, editor.block("intro-photo"), 200);
			await expect(editor.selected).toHaveText("Photo");
			await expect(editor.button("Undo")).toBeDisabled();
		}
		expect((await announced()).join("\n")).not.toContain("was dropped");
	});

	test("a press held without moving selects the block, drags nothing and saves nothing", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);
		const version = (await pages.detail(pageId)).latestVersion.version;
		const announced = await editor.recordAnnouncements();

		await editor.block("intro-title").click();
		await press(page, editor.block("intro-photo"), 300);
		await expect(editor.selected).toHaveText("Photo");
		await expect(editor.button("Undo")).toBeDisabled();
		const said = (await announced()).join("\n");
		expect(said).not.toContain("Picked up");
		expect(said).not.toContain("was dropped");
		await expect(editor.status).toHaveText("Saved");
		expect((await pages.detail(pageId)).latestVersion.version).toBe(version);
	});

	test("Select parent block and a click back on the child record nothing", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);

		await editor.block("intro-photo").click();
		await expect(editor.selected).toHaveText("Photo");
		await editor.button("Select parent block").click();
		await expect(editor.selected).toHaveText("Section");
		await editor.block("intro-photo").click();
		await expect(editor.selected).toHaveText("Photo");
		await expect(editor.button("Undo")).toBeDisabled();
	});

	test("selecting blocks through Layers records nothing", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);
		await editor.drawer.getByRole("tab", { name: "Layers" }).click();
		const layers = editor.drawer.getByRole("tabpanel", { name: "Layers" });
		const layer = (name: string) => layers.getByText(name, { exact: true });
		const expand = () =>
			layers
				.getByRole("button", { name: "Expand", exact: true })
				.first()
				.click();
		const pick = async (row: Locator, label: string) => {
			await row.click();
			await expect(editor.selected).toHaveText(label);
		};

		await pick(layer("Section · Welcome in"), "Section");
		await expand();
		await pick(layer("Heading in Welcome in"), "Heading");
		await pick(layer("Photo in Welcome in"), "Photo");
		await pick(layer("Section"), "Section");
		await expand();
		await pick(layer("Photos"), "Photos");
		await expand();
		await pick(layer("Photo").last(), "Photo 2");
		await expect(editor.button("Undo")).toBeDisabled();
	});

	test("a click on an empty photo slot selects it and records nothing", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);
		const announced = await editor.recordAnnouncements();

		await editor.canvas.getByText("Add a photo", { exact: true }).click();
		await expect(editor.selected).toHaveText("Photo 2");
		await expect(
			editor.settings.getByRole("button", { name: "Upload photo" }),
		).toBeVisible();
		await expect(editor.button("Undo")).toBeDisabled();
		expect((await announced()).join("\n")).not.toContain("was dropped");
	});
});

test.describe("action bar", () => {
	test.use({ seed: "bar" });

	test("the bar names the selection as a breadcrumb whose parent crumb selects the parent and records nothing", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);
		const version = (await pages.detail(pageId)).latestVersion.version;
		const parentCrumb = (name: string) =>
			editor.actionBar.getByRole("button", {
				name: `Select the whole ${name} block`,
				exact: true,
			});

		await editor.select("gallery-2");
		await expect(editor.selected).toHaveText("Photo 2");
		await expect(editor.breadcrumb).toHaveText("Photos › Photo 2");
		await expect(parentCrumb("Photos")).toHaveAttribute(
			"title",
			"Select the whole Photos block",
		);
		await expect(
			editor.actionBar.getByRole("button", { name: "Select parent" }),
		).toHaveCount(0);

		await parentCrumb("Photos").click();
		await expect(editor.selected).toHaveText("Photos");
		await expect(editor.breadcrumb).toHaveText("Section › Photos");
		await expect(editor.button("Undo")).toBeDisabled();

		await editor.select("intro-title");
		await expect(editor.breadcrumb).toHaveText(
			"Section · Welcome in › Heading",
		);
		await editor.select("intro");
		await expect(editor.breadcrumb).toHaveText("Section · Welcome in");
		await expect(
			editor.actionBar.getByRole("button", { name: /^Select the whole/ }),
		).toHaveCount(0);
		await editor.barMenu.click();
		for (const action of ["Duplicate", "Delete"])
			await expect(editor.barAction(action)).toBeVisible();

		await expect(editor.status).toHaveText("Saved");
		expect((await pages.detail(pageId)).latestVersion.version).toBe(version);
	});

	test("the bar sits inside a tall Section's top-right corner and covers nothing of the Section above, also for a short Section, on every view", async ({
		pages,
		editor,
	}) => {
		const lines = Array.from({ length: 4 }, (_, n) =>
			heading(`tall-${n}`, `Line ${n}`),
		);
		const pageId = await pages.create([
			section("first", [heading("first-title", "First part")]),
			section("tall", lines),
			section("short", [heading("short-title", "Short part")]),
		]);
		await editor.open(pageId);
		const bar = () => box(editor.actionBar);
		const block = (id: string) => box(editor.block(id));

		for (const view of ["Desktop", "Tablet", "Phone"]) {
			await editor.button(view).click();
			await editor.select("tall");
			await expect
				.poll(
					async () =>
						inCorner(await bar(), await block("tall")) &&
						!overlaps(await bar(), await block("first")),
					{ message: `tall, ${view}` },
				)
				.toBe(true);
			await editor.select("short");
			await expect(editor.breadcrumb).toHaveText("Section · Short part");
			await expect
				.poll(
					async () =>
						overlaps(await bar(), await block("short")) &&
						!overlaps(await bar(), await block("tall")),
					{ message: `short, ${view}` },
				)
				.toBe(true);
		}
	});

	test("a half-width photo holds the bar in its corner with the whole parent crumb and photo actions, and its Photos block holds the bar above the photos", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(clickPage());
		await editor.open(pageId);

		await editor.select("gallery-1");
		await expect(editor.breadcrumb).toHaveText("Photos › Photo 1");
		await expect
			.poll(async () =>
				inCorner(
					await box(editor.actionBar),
					await box(editor.block("gallery-1")),
				),
			)
			.toBe(true);
		const parentCrumb = editor.actionBar.getByRole("button", {
			name: "Select the whole Photos block",
		});
		expect(await whole(parentCrumb.getByText("Photos"))).toBe(true);
		await editor.barMenu.click();
		for (const action of ["Duplicate photo", "Delete photo"])
			await expect(editor.barAction(action)).toBeVisible();
		await editor.barMenu.click();
		await expect(editor.barAction("Delete photo")).toBeHidden();

		await parentCrumb.click();
		await expect(editor.breadcrumb).toHaveText("Section › Photos");
		await expect
			.poll(async () => {
				const bar = await box(editor.actionBar);
				return (
					bar.y + bar.height <= (await box(editor.block("gallery-photos"))).y
				);
			})
			.toBe(true);
		await editor.actionBar
			.getByRole("button", { name: "Select the whole Section block" })
			.click();
		await expect(editor.selected).toHaveText("Section");
		await expect(editor.breadcrumb).toHaveText("Section");
		await expect(editor.button("Undo")).toBeDisabled();
	});

	test("the open menu keeps the shortcuts from the block, and Escape closes only the menu", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(twoSections());
		await editor.open(pageId);
		await editor.block("first-title").click();
		await expect(editor.breadcrumb).toHaveText(/› Heading$/);

		await editor.barMenu.click();
		await expect(editor.barAction("Delete")).toBeVisible();
		for (const key of [
			"Delete",
			"Backspace",
			"ArrowDown",
			"ArrowUp",
			"Alt+ArrowDown",
			"Alt+ArrowUp",
		]) {
			await page.keyboard.press(key);
			await expect(editor.barAction("Delete"), key).toBeVisible();
			await expect(editor.selected, key).toHaveText("Heading");
		}
		await expect(editor.block("first-title")).toBeVisible();
		await expect(editor.button("Undo")).toBeDisabled();

		await page.keyboard.press("Escape");
		await expect(editor.barAction("Delete")).toBeHidden();
		await expect(editor.selected).toHaveText("Heading");
		await expect(editor.breadcrumb).toHaveText(/› Heading$/);

		await page.keyboard.press("Escape");
		await expect(editor.selected).toHaveText("Section");
		await page.keyboard.press("Escape");
		await expect(editor.actionBar).toHaveCount(0);
	});

	test("a photo narrower than the bar keeps the bar above it", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			...welcome(),
			section("row", [
				{
					type: "Photos",
					props: {
						id: "row-photos",
						gap: "medium",
						phoneLayout: "stack",
						items: ["a", "b", "c", "d"].map((n) =>
							photoBlock(`row-${n}`, "/logo512.png"),
						),
					},
				},
			]),
		]);
		await editor.open(pageId);

		await editor.select("row-d");
		await expect(editor.breadcrumb).toHaveText("Photos › Photo 4");
		const photo = await box(editor.block("row-d"));
		await expect
			.poll(async () => {
				const bar = await box(editor.actionBar);
				return bar.width + 8 > photo.width && bar.y + bar.height <= photo.y;
			})
			.toBe(true);
	});
});

test.describe("layers", () => {
	test.use({ seed: "layers" });

	test("Layers rows carry the canvas names, follow a heading edit, and a row found by name drags and saves", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("welcome", [
				heading("welcome-title", "Welcome"),
				richText("welcome-text", "Come in"),
			]),
			section("find-us", [
				heading("find-us-title", "Find us"),
				{
					type: "Image",
					props: {
						id: "find-us-photo",
						src: "/logo512.png",
						alt: "",
						aspect: "square",
					},
				},
			]),
			section("hours", [richText("hours-text", "Open daily")]),
		]);
		await editor.open(pageId);
		await editor.drawer.getByRole("tab", { name: "Layers" }).click();
		const layers = editor.drawer.getByRole("tabpanel", { name: "Layers" });
		const row = (id: string) =>
			layers.locator(`li[data-puck-layer-tree-id="${id}"]`);
		const name = (id: string) => row(id).locator(":scope > div").first();
		const topRows = layers
			.getByRole("list")
			.first()
			.locator(":scope > li > div:first-child");

		await expect(topRows).toHaveText([
			"Section · Welcome",
			"Section · Find us",
			"Section",
		]);
		await row("find-us")
			.getByRole("button", { name: "Expand", exact: true })
			.click();
		await expect(name("find-us-title")).toHaveText("Heading in Find us");

		await name("find-us-title").click();
		await expect(editor.selected).toHaveText("Heading");
		await editor.settings.getByLabel("Text", { exact: true }).fill("Visit us");
		await expect(name("find-us")).toHaveText("Section · Visit us");
		await expect(name("find-us-title")).toHaveText("Heading in Visit us");

		await row("find-us")
			.getByRole("button", { name: "Collapse", exact: true })
			.click();
		const target = await name("welcome").boundingBox();
		if (!target) throw new Error("No Welcome row");
		await drag(page, layers.getByText("Section · Visit us", { exact: true }), {
			x: target.x + target.width / 2,
			y: target.y + 2,
		});
		await expect(topRows).toHaveText([
			"Section · Visit us",
			"Section · Welcome",
			"Section",
		]);
		await expect(
			editor.canvas.locator(
				'[data-puck-component="find-us"] ~ [data-puck-component="welcome"]',
			),
		).toHaveCount(1);
		await expect(editor.button("Undo")).toBeEnabled();

		await editor.save();
		const saved = await pages.saved(pageId);
		expect(saved.map((block) => block.props.id)).toEqual([
			"find-us",
			"welcome",
			"hours",
		]);
	});
});

test.describe("on Starter", () => {
	test.use({ seed: "starter" });

	test("Booking is a locked tile that explains the upgrade and can't be dragged in", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create();
		await editor.open(pageId);
		const firstRun = editor.canvas.getByRole("button", {
			name: "Add Hero",
			exact: true,
		});
		await expect(firstRun).toBeVisible();

		const locked = editor.drawer.getByRole("button", {
			name: "Booking: upgrade to use",
		});
		const zone = await editor.rootZone.boundingBox();
		if (!zone) throw new Error("No root zone");
		await drag(page, locked, {
			x: zone.x + zone.width / 2,
			y: zone.y + zone.height / 2,
		});
		await expect(firstRun).toBeVisible();
		await expect(editor.status).toHaveText("Saved");

		await locked.click();
		const dialog = page.getByRole("dialog");
		await expect(
			dialog.getByText("Booking comes with the Business plan"),
		).toBeVisible();
		await expect(
			dialog.getByRole("button", { name: "Upgrade plan" }),
		).toHaveAttribute("href", /\/account\/billing\?change=plan/);
		await page.keyboard.press("Escape");
		await expect(dialog).toBeHidden();

		await firstRun.click();
		await expect(editor.selected).toHaveText("Hero");
		await expect(firstRun).toHaveCount(0);
		await editor.save();
		expect(outline(await pages.saved(pageId))).toEqual([
			{ Hero: ["Heading", "RichText", "Button"] },
		]);
	});
});

test.describe("autosave", () => {
	test.use({ seed: "secondPro" });

	test("a save in another tab pauses autosave until the owner keeps theirs or loads the latest", async ({
		page,
		context,
		org,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		const savedTitle = () => titleSaved(pages, pageId);
		const other = editorFor(await context.newPage(), org);
		await editor.open(pageId);
		await other.open(pageId);

		await editTitle(other, "From tab B");
		await expect.poll(savedTitle).toBe("From tab B");
		await editTitle(editor, "From tab A");
		const banner = conflictBanner(editor);
		await expect(banner).toBeVisible();
		await expect(editor.status).toHaveText("Not saved");
		expect(await savedTitle()).toBe("From tab B");

		await banner.getByRole("button", { name: "Keep mine" }).click();
		await expect(banner).toBeHidden();
		await expect(editor.status).toHaveText("Saved");
		expect(await savedTitle()).toBe("From tab A");

		await other.open(pageId);
		await editTitle(other, "Tab B again");
		await expect.poll(savedTitle).toBe("Tab B again");
		await editTitle(editor, "Tab A again");
		await expect(banner).toBeVisible();
		await banner.getByRole("button", { name: "Load latest" }).click();
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Load latest" })
			.click();
		await expect(editor.block("title")).toHaveText("Tab B again");
		await expect(editor.status).toHaveText("Saved");
		expect(await savedTitle()).toBe("Tab B again");
	});

	test("Back straight after typing saves the edit and leaves with no prompt", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		await editor.open(pageId);

		await editTitle(editor, "Welcome to the salon");
		await expect(editor.status).toHaveText("Saving…");
		await editor.back.click();
		await expect(page).toHaveURL(new RegExp(`/pages/${pageId}$`));
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		expect(await titleSaved(pages, pageId)).toBe("Welcome to the salon");
	});

	test("Back with a save that can't go through asks first, and Cancel keeps the edits", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		await editor.open(pageId);
		const content = `**/pages/${pageId}/content`;
		await page.route(content, (route) =>
			route.request().method() === "PUT" ? route.abort() : route.continue(),
		);

		await editTitle(editor, "Welcome to the salon");
		await editor.back.click();
		const prompt = page.getByRole("alertdialog");
		await expect(prompt).toContainText("Leave without saving?");
		await prompt.getByRole("button", { name: "Cancel" }).click();
		await expect(prompt).toBeHidden();
		await expect(page).toHaveURL(/\/edit$/);
		await expect(editor.block("title")).toHaveText("Welcome to the salon");

		await page.unroute(content);
		await editor.button("Retry now").click();
		await expect(editor.status).toHaveText("Saved");
		expect(await titleSaved(pages, pageId)).toBe("Welcome to the salon");
	});

	test("an edit saves with no click and survives a reload, and Ctrl+S saves what was just typed", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		await editor.open(pageId);
		const textField = editor.settings.getByLabel("Text", { exact: true });
		const savedTitle = () => titleSaved(pages, pageId);

		await editor.block("title").click();
		await textField.fill("Welcome to the salon");
		await expect(editor.status).toHaveText("Saving…");
		await expect(editor.status).toHaveText("Saved");
		expect(await savedTitle()).toBe("Welcome to the salon");

		await page.reload();
		await expect(editor.block("title")).toHaveText("Welcome to the salon");
		await expect(editor.status).toHaveText("Saved");

		await editor.block("title").click();
		await textField.press("End");
		await textField.pressSequentially(" today");
		// Autosave waits a second after the last key; the shortcut doesn't
		const put = page.waitForRequest(
			(request) =>
				request.method() === "PUT" &&
				request.postData()?.includes("Welcome to the salon today") === true,
			{ timeout: 500 },
		);
		await page.keyboard.press("ControlOrMeta+s");
		await put;
		await expect(editor.status).toHaveText("Saved");
		await expect(page.getByText("Changes saved")).toHaveCount(0);
		expect(await savedTitle()).toBe("Welcome to the salon today");
	});
});

test.describe("move buttons", () => {
	test.use({ seed: "moves" });

	/** Photos a, b, c side by side, stacked on a phone. */
	const photoRow = (): Block => ({
		type: "Photos",
		props: {
			id: "row",
			gap: "medium",
			phoneLayout: "stack",
			items: ["a", "b", "c"].map((n) =>
				photoBlock(`photo-${n}`, "/logo512.png"),
			),
		},
	});

	test("the move buttons name what moves and follow the preview: a photo goes left and right in its row, up and down when the phone stacks it", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("salon", [photoRow()]),
			section("hours", [
				heading("hours-title", "Opening hours"),
				{
					type: "Columns",
					props: {
						id: "columns",
						count: "2",
						column1: [heading("address", "Address"), heading("phone", "Phone")],
						column2: [],
						column3: [],
						column4: [],
					},
				},
			]),
		]);
		await editor.open(pageId);
		const left = editor.button("Move photo left");
		const right = editor.button("Move photo right");

		await editor.block("photo-b").click();
		await expect(editor.selected).toHaveText("Photo 2");
		await expect(left).toBeEnabled();
		expect(await whole(right)).toBe(true);
		await right.click();
		await expect(right).toBeDisabled();
		await editor.save();
		const [salon] = await pages.saved(pageId);
		const [row] = (salon?.props["items"] ?? []) as Block[];
		expect(
			((row?.props["items"] ?? []) as Block[]).map((photo) => photo.props.id),
		).toEqual(["photo-a", "photo-c", "photo-b"]);

		await editor.button("Phone").click();
		await expect(editor.button("Move photo up")).toBeEnabled();
		await expect(editor.button("Move photo down")).toBeDisabled();
		await expect(left).toHaveCount(0);

		await editor.button("Select parent block").click();
		await expect(editor.selected).toHaveText("Photos");
		await editor.settings.getByText("Side by side", { exact: true }).click();
		await expect(
			editor.settings.getByRole("radio", { name: "Side by side" }),
		).toBeChecked();
		// below the Photos bar, which covers the top of a phone-wide photo
		const narrow = editor.block("photo-b");
		await narrow.click({
			position: { x: 8, y: (await box(narrow)).height - 8 },
		});
		await expect(editor.selected).toHaveText("Photo 3");
		await expect(right).toBeDisabled();
		await expect(left).toBeEnabled();

		await editor.button("Desktop").click();
		await editor.block("address").click();
		await expect(editor.button("Move up in column")).toBeDisabled();
		await expect(editor.button("Move down in column")).toBeEnabled();
		expect(await whole(editor.button("Move down in column"))).toBe(true);
		await editor.select("salon");
		await expect(editor.selected).toHaveText("Section");
		await expect(editor.button("Move up")).toBeDisabled();
		await expect(editor.button("Move down")).toBeEnabled();
	});

	test("Alt+← and Alt+→ move a photo along its side-by-side row and leave other blocks and the page alone", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("salon", [photoRow()]),
			section("hours", [
				heading("hours-title", "Opening hours"),
				heading("closing", "Closed on Sundays"),
			]),
		]);
		await editor.open(pageId);
		const url = page.url();

		await editor.block("closing").click();
		await expect(editor.selected).toHaveText("Heading");
		await page.keyboard.press("Alt+ArrowLeft");
		await page.keyboard.press("Alt+ArrowRight");
		await expect(editor.button("Move up in section")).toBeEnabled();
		await expect(editor.button("Move down in section")).toBeDisabled();

		await editor.block("photo-a").click();
		await expect(editor.selected).toHaveText("Photo 1");
		await page.keyboard.press("Alt+ArrowRight");
		await expect(editor.button("Move photo left")).toBeEnabled();
		await expect(editor.selected).toHaveText("Photo 2");
		await editor.save();
		expect(page.url()).toBe(url);
		const [salon, hours] = await pages.saved(pageId);
		const [row] = (salon?.props["items"] ?? []) as Block[];
		expect(
			((row?.props["items"] ?? []) as Block[]).map((photo) => photo.props.id),
		).toEqual(["photo-b", "photo-a", "photo-c"]);
		expect(
			((hours?.props["items"] ?? []) as Block[]).map((block) => block.props.id),
		).toEqual(["hours-title", "closing"]);
	});
});

test.describe("toast placement", () => {
	test.use({ seed: "toasts" });

	test("the publish toast leaves the settings panel's move buttons uncovered and working", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("intro", [
				heading("one", "One"),
				heading("two", "Two"),
				heading("three", "Three"),
			]),
		]);
		await editor.open(pageId);
		await editor.block("two").click();
		await expect(editor.selected).toHaveText("Heading");

		await editor.button("Publish").click();
		const published = editor.toast("Page published");
		await expect(published).toBeVisible();
		await expect.poll(() => overCanvas(editor, published)).toBe(true);

		await editor.button("Move up in section").click();
		await expect(editor.button("Move up in section")).toBeDisabled();
		await editor.button("Move down in section").click();
		await expect(editor.button("Move up in section")).toBeEnabled();
		await expect(published).toBeVisible();
	});

	test("a delete toast and a publish toast stack upward inside the canvas column", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("intro", [
				heading("title", "Welcome"),
				heading("spare", "Spare"),
			]),
		]);
		await editor.open(pageId);
		await editor.block("spare").click();
		await editor.settings
			.getByRole("button", { name: "Delete", exact: true })
			.click();
		await expect(editor.deleteToast).toBeVisible();
		await editor.button("Publish").click();
		const published = editor.toast("Page published");
		await expect(published).toBeVisible();
		await expect(editor.deleteToast).toBeVisible();

		for (const toast of [published, editor.deleteToast])
			await expect.poll(() => overCanvas(editor, toast)).toBe(true);
		// Collapsed, the older toast peeks out above the newer one
		await expect
			.poll(
				async () =>
					(await box(editor.deleteToast)).y < (await box(published)).y,
			)
			.toBe(true);

		await published.hover();
		await expect
			.poll(async () => {
				const older = await box(editor.deleteToast);
				return older.y + older.height <= (await box(published)).y;
			})
			.toBe(true);
		for (const toast of [published, editor.deleteToast])
			expect(await overCanvas(editor, toast)).toBe(true);
	});

	test("outside the editor, the detail page's Page saved toast still opens top-right", async ({
		page,
		org,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		await page.goto(`/dashboard/${org.slug}/pages/${pageId}`);
		await page.getByLabel("Title", { exact: true }).fill("Renamed page");
		await editor.button("Save changes").click();
		const saved = editor.toast("Page saved");
		await expect(saved).toBeVisible();

		const windowWidth = page.viewportSize()?.width ?? 0;
		await expect
			.poll(async () => {
				const shown = await box(saved);
				return (
					shown.y >= 0 &&
					shown.y < 100 &&
					shown.x > windowWidth / 2 &&
					shown.x + shown.width > windowWidth - 100
				);
			})
			.toBe(true);
	});
});

test.describe("publishing", () => {
	test.use({ seed: "thirdPro" });

	/** The page as customers see it, in a tab of its own. */
	const storefront = async (
		context: BrowserContext,
		pages: { detail: (pageId: string) => Promise<PageDetailDto> },
		org: { slug: string },
		pageId: string,
	) => {
		const tab = await context.newPage();
		const path = `/${org.slug}/${(await pages.detail(pageId)).slug}`;
		return {
			path,
			heading: async () => {
				await tab.goto(path);
				return tab.getByRole("heading", { level: 2 }).first().textContent();
			},
		};
	};

	test("Publish straight after an edit publishes that edit and links to the live page", async ({
		context,
		org,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		const live = await storefront(context, pages, org, pageId);
		await editor.open(pageId);
		await expect(editor.pageState).toHaveText("Draft, not public");
		await editor.button("Publish").click();
		await expect(editor.pageState).toHaveText("Live");
		expect(await live.heading()).toBe("Welcome");

		await editTitle(editor, "Welcome to the salon");
		await expect(editor.pageState).toHaveText("Changes not live yet");
		await editor.button("Publish changes").click();
		await expect(editor.page.getByText("Changes published")).toBeVisible();
		await expect(editor.pageState).toHaveText("Live");
		await expect(editor.button("Publish changes")).toBeHidden();
		await expect(
			editor.page.getByRole("banner").getByRole("link", { name: live.path }),
		).toHaveAttribute("href", live.path);
		expect(await live.heading()).toBe("Welcome to the salon");
		expect(await titleSaved(pages, pageId)).toBe("Welcome to the salon");
	});

	test("Undo back to what's live shows Live; Discard restores what's live, and the live page doesn't change", async ({
		page,
		context,
		org,
		pages,
		editor,
	}) => {
		const pageId = await pages.create(welcome());
		const pinned = (await pages.publish(pageId)).latestVersion.version;
		const live = await storefront(context, pages, org, pageId);
		await editor.open(pageId);
		await expect(editor.pageState).toHaveText("Live");

		await editTitle(editor, "Oops");
		await expect.poll(() => titleSaved(pages, pageId)).toBe("Oops");
		await expect(editor.pageState).toHaveText("Changes not live yet");
		await editor.button("Undo").click();
		await expect.poll(() => titleSaved(pages, pageId)).toBe("Welcome");
		await expect(editor.status).toHaveText("Saved");
		await expect(editor.pageState).toHaveText("Live");

		await editTitle(editor, "Not ready yet");
		await expect(editor.status).toHaveText("Saved");
		await expect(editor.pageState).toHaveText("Changes not live yet");
		expect(await live.heading()).toBe("Welcome");

		await editor.button("Discard changes").click();
		const confirm = page.getByRole("alertdialog");
		await expect(confirm).toContainText("undo history");
		await confirm.getByRole("button", { name: "Discard changes" }).click();
		await expect(editor.block("title")).toHaveText("Welcome");
		await expect(editor.pageState).toHaveText("Live");
		await expect(editor.status).toHaveText("Saved");
		await expect(editor.button("Discard changes")).toBeHidden();

		const after = await pages.detail(pageId);
		expect(await titleSaved(pages, pageId)).toBe("Welcome");
		expect(after.hasUnpublishedChanges).toBe(false);
		expect(after.publishedVersion).toBeGreaterThan(pinned);
		expect(await live.heading()).toBe("Welcome");
	});

	test("Publish warns about empty photos and sample text, shows the block, and publishes anyway", async ({
		page,
		pages,
		editor,
	}) => {
		const photo = (id: string): Block => ({
			type: "Image",
			props: { id, src: "", alt: "", aspect: "square" },
		});
		const pageId = await pages.create([
			section("intro", [heading("title", "Heading")]),
			{
				type: "Photos",
				props: {
					id: "photos",
					gap: "medium",
					phoneLayout: "stack",
					items: [photo("photo-1"), photo("photo-2")],
				},
			},
		]);
		await editor.open(pageId);
		const dialog = page.getByRole("alertdialog");
		const rows = dialog.getByRole("listitem");

		await editor.button("Publish").click();
		await expect(rows).toHaveText([
			/^Heading in Section · Still has its sample text/,
			/^Photo 1 in Photos · Has no photo/,
			/^Photo 2 in Photos · Has no photo/,
		]);
		await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
		await rows.nth(1).getByRole("button", { name: "Show" }).click();
		await expect(dialog).toBeHidden();
		await expect(editor.selected).toHaveText("Photo 1");
		await expect(editor.block("photo-1")).toBeInViewport();
		await expect(editor.pageState).toHaveText("Draft, not public");

		await editor.button("Publish").click();
		await dialog.getByRole("button", { name: "Publish anyway" }).click();
		await expect(editor.pageState).toHaveText("Live");
		await expect(dialog).toBeHidden();

		await editTitle(editor, "Our work");
		await expect(editor.status).toHaveText("Saved");
		await editor.back.click();
		await expect(
			page.getByRole("heading", { name: "Publishing" }),
		).toBeVisible();
		await page.getByRole("button", { name: "Publish changes" }).click();
		await expect(rows).toHaveText([/Has no photo$/, /Has no photo$/]);
		await expect(dialog.getByRole("button", { name: "Show" })).toHaveCount(0);
		await expect(
			dialog.getByRole("link", { name: "Open the editor" }),
		).toBeVisible();
		await dialog.getByRole("button", { name: "Publish anyway" }).click();
		await expect(page.getByText("Changes published")).toBeVisible();
		expect((await pages.detail(pageId)).hasUnpublishedChanges).toBe(false);
	});

	test("Discard on the detail page drops a draft saved earlier", async ({
		page,
		org,
		pages,
	}) => {
		const pageId = await pages.create(welcome());
		await pages.publish(pageId);
		await pages.saveElsewhere(pageId, [
			section("intro", [heading("title", "Draft only")]),
		]);
		await page.goto(`/dashboard/${org.slug}/pages/${pageId}`);

		await page.getByRole("button", { name: "Discard changes" }).click();
		await page
			.getByRole("alertdialog")
			.getByRole("button", { name: "Discard changes" })
			.click();
		await expect(page.getByText("Changes discarded")).toBeVisible();
		await expect(
			page.getByRole("button", { name: "Discard changes" }),
		).toBeHidden();
		expect(await titleSaved(pages, pageId)).toBe("Welcome");
	});

	test("Publish on the detail page after a save elsewhere refuses once, then publishes the newer draft", async ({
		page,
		context,
		org,
		pages,
	}) => {
		const pageId = await pages.create(welcome());
		await pages.publish(pageId);
		await pages.saveElsewhere(pageId, [
			section("intro", [heading("title", "First draft")]),
		]);
		await page.goto(`/dashboard/${org.slug}/pages/${pageId}`);
		const publish = page.getByRole("button", { name: "Publish changes" });
		await expect(publish).toBeVisible();
		await pages.saveElsewhere(pageId, [
			section("intro", [heading("title", "Second draft")]),
		]);

		await publish.click();
		await expect(
			page.getByText("This page changed somewhere else"),
		).toBeVisible();
		await publish.click();
		await expect(page.getByText("Changes published")).toBeVisible();
		const live = await storefront(context, pages, org, pageId);
		expect(await live.heading()).toBe("Second draft");
	});
});

test.describe("photos", () => {
	test.use({ seed: "photos" });

	const emptyPhoto = (id: string, alt = ""): Block => ({
		type: "Image",
		props: { id, src: "", alt, aspect: "square" },
	});

	/** A JPEG drawn in the browser, so no binary fixture has to live in the repo. */
	const jpeg = async (
		page: Page,
		width: number,
		height: number,
	): Promise<Buffer> => {
		const base64 = await page.evaluate(
			([w, h]) => {
				const canvas = document.createElement("canvas");
				canvas.width = w;
				canvas.height = h;
				const context = canvas.getContext("2d");
				if (!context) throw new Error("no 2d context");
				const gradient = context.createLinearGradient(0, 0, w, h);
				gradient.addColorStop(0, "#c084fc");
				gradient.addColorStop(1, "#f59e0b");
				context.fillStyle = gradient;
				context.fillRect(0, 0, w, h);
				return canvas.toDataURL("image/jpeg", 0.9).split(",")[1] ?? "";
			},
			[width, height] as const,
		);
		return Buffer.from(base64, "base64");
	};

	test("a photo from the device fills an Image with a fitting shape in one undo step, a second photo takes the row's shape without changing the first, and a text file is refused", async ({
		page,
		pages,
		editor,
		org,
	}) => {
		const pageId = await pages.create([
			{
				type: "Photos",
				props: {
					id: "photos",
					gap: "medium",
					phoneLayout: "stack",
					items: [emptyPhoto("photo-1"), emptyPhoto("photo-2")],
				},
			},
		]);
		await editor.open(pageId);
		const stored = new RegExp(
			`/api/files/pages/${org.orgId}/[^/]+/\\d+\\.jpg$`,
		);
		const photo = editor.block("photo-1").locator("img");
		const shape = editor.settings.getByRole("combobox", { name: "Shape" });
		const fileInput = editor.settings.getByLabel("Upload photo");
		const wideNotice = editor.settings.getByText(
			"Set to Wide for your landscape photo. The other photos in this row match.",
		);
		const matchNotice = editor.settings.getByText(
			"Set to Wide to match this row.",
		);
		const cropLine = editor.settings.getByText(
			"Wide hides the top and bottom of this photo. Choose Original to show all of it.",
		);
		const rowLine = editor.settings.getByText(
			"Every photo in this row uses this shape.",
		);

		await editor.block("photo-1").click();
		await expect(editor.selected).toHaveText("Photo 1");
		await expect(
			editor.settings.getByText("Describe the photo for people"),
		).toBeHidden();
		await fileInput.setInputFiles({
			name: "salon.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 1600, 900),
		});
		await expect(photo).toHaveAttribute("src", stored);
		await expect(shape).toContainText("Wide");
		await expect(wideNotice).toBeVisible();
		await expect(
			editor.settings.getByText("Describe the photo for people"),
		).toBeVisible();

		await editor.button("Undo").click();
		await expect(photo).toHaveCount(0);
		await expect(shape).toContainText("Square");
		await expect(wideNotice).toBeHidden();
		await editor.button("Redo").click();
		await expect(photo).toHaveAttribute("src", stored);
		await expect(shape).toContainText("Wide");
		await expect(wideNotice).toBeVisible();

		await fileInput.setInputFiles({
			name: "notes.txt",
			mimeType: "text/plain",
			buffer: Buffer.from("not a photo"),
		});
		await expect(editor.settings.getByRole("alert")).toHaveText(
			/can't be read as a photo/,
		);
		await expect(photo).toHaveAttribute("src", stored);

		const secondPhoto = editor.block("photo-2").locator("img");
		const firstBefore = await photo.boundingBox();
		await editor.block("photo-2").click();
		await expect(shape).toContainText("Wide");
		await expect(rowLine).toBeVisible();
		await expect(wideNotice).toBeHidden();
		await fileInput.setInputFiles({
			name: "chair.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 900, 1200),
		});
		await expect(secondPhoto).toHaveAttribute("src", stored);
		await expect(shape).toContainText("Wide");
		await expect(matchNotice).toBeVisible();
		await expect(cropLine).toBeVisible();
		await expect(rowLine).toBeVisible();
		await expect(photo).toHaveClass(/aspect-video/);
		expect(await photo.boundingBox()).toEqual(firstBefore);

		await editor.button("Undo").click();
		await expect(secondPhoto).toHaveCount(0);
		await expect(photo).toHaveAttribute("src", stored);
		await expect(photo).toHaveClass(/aspect-video/);
		await editor.button("Redo").click();
		await expect(secondPhoto).toHaveAttribute("src", stored);
		await expect(matchNotice).toBeVisible();

		// Puck records history 250 ms after a change; a pick sooner joins the upload's undo step
		await page.waitForTimeout(300);
		await shape.click();
		await page.getByRole("option", { name: "Original", exact: true }).click();
		await expect(shape).toContainText("Original");
		await expect(matchNotice).toBeHidden();
		await editor.button("Undo").click();
		await expect(shape).toContainText("Wide");
		await expect(matchNotice).toBeHidden();

		await editor.save();
		const [photos] = await pages.saved(pageId);
		const [first, second] = (photos?.props["items"] ?? []) as Block[];
		expect(first?.props["src"]).toMatch(stored);
		expect(second?.props["src"]).toMatch(stored);
		expect(first?.props["aspect"]).toBe("wide");
		expect(second?.props["aspect"]).toBe("wide");
		expect(JSON.stringify(photos)).not.toMatch(/blob:|data:/);
	});

	test("a Shape picked on one photo sets the whole Photos row in one undo step, an upload into an Original row keeps Original, and a Photo outside a row changes alone", async ({
		page,
		pages,
		editor,
	}) => {
		const filled = (id: string): Block => ({
			type: "Image",
			props: { id, src: "/logo512.png", alt: "", aspect: "wide" },
		});
		const pageId = await pages.create([
			section("gallery", [
				{
					type: "Photos",
					props: {
						id: "photos",
						gap: "medium",
						phoneLayout: "stack",
						items: [filled("photo-1"), filled("photo-2")],
					},
				},
				filled("single"),
			]),
		]);
		await editor.open(pageId);
		const shape = editor.settings.getByRole("combobox", { name: "Shape" });
		const rowLine = editor.settings.getByText(
			"Every photo in this row uses this shape.",
		);
		const img = (id: string) => editor.block(id).locator("img:visible");
		const chooseShape = async (option: string) => {
			await shape.click();
			await page.getByRole("option", { name: option, exact: true }).click();
		};

		await editor.block("photo-2").click();
		await expect(shape).toContainText("Wide");
		await expect(rowLine).toBeVisible();
		await chooseShape("Original");
		await expect(shape).toContainText("Original");
		for (const id of ["photo-1", "photo-2"])
			await expect(img(id)).not.toHaveClass(/aspect-video/);
		await expect(img("single")).toHaveClass(/aspect-video/);

		await editor.button("Undo").click();
		await expect(shape).toContainText("Wide");
		for (const id of ["photo-1", "photo-2"])
			await expect(img(id)).toHaveClass(/aspect-video/);
		await editor.button("Redo").click();
		await expect(shape).toContainText("Original");
		await editor.block("photo-1").click();
		await expect(shape).toContainText("Original");
		await expect(rowLine).toBeVisible();

		await editor.save();
		const aspects = async () => {
			const [gallery] = await pages.saved(pageId);
			const [photos, single] = (gallery?.props["items"] ?? []) as Block[];
			return [
				...((photos?.props["items"] ?? []) as Block[]),
				...(single ? [single] : []),
			].map((block) => block.props["aspect"]);
		};
		expect(await aspects()).toEqual(["auto", "auto", "wide"]);

		await editor.block("photo-2").click();
		await editor.settings.getByLabel("Upload photo").setInputFiles({
			name: "salon.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 1600, 900),
		});
		await expect(img("photo-2")).toHaveAttribute(
			"src",
			/\/api\/files\/pages\//,
		);
		await expect(shape).toContainText("Original");
		await expect(img("photo-1")).not.toHaveClass(/aspect-/);

		await editor.block("single").click();
		await expect(editor.selected).toHaveText("Photo");
		await expect(rowLine).toBeHidden();
		await chooseShape("Square");
		await expect(img("single")).toHaveClass(/aspect-square/);
		for (const id of ["photo-1", "photo-2"])
			await expect(img(id)).not.toHaveClass(/aspect-/);
		await editor.save();
		expect(await aspects()).toEqual(["auto", "auto", "square"]);
	});

	/** Holds photo uploads at the network until `release` is called. */
	const holdUploads = async (page: Page) => {
		const gate = Promise.withResolvers<void>();
		await page.route("**/page-images", async (route) => {
			await gate.promise;
			await route.continue().catch(() => {});
		});
		return gate.resolve;
	};

	test("Publish during an upload waits for it and publishes the photo", async ({
		page,
		pages,
		editor,
		org,
	}) => {
		const pageId = await pages.create([
			section("gallery", [emptyPhoto("photo-1", "Our salon")]),
		]);
		await editor.open(pageId);
		const release = await holdUploads(page);

		await editor.select("photo-1");
		await editor.settings.getByLabel("Upload photo").setInputFiles({
			name: "salon.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 1200, 900),
		});
		await expect(editor.status).toHaveText("Uploading…");
		await editor.button("Publish").click();
		await expect(editor.button("Publishing…")).toBeVisible();
		release();

		await expect(page.getByText("Page published")).toBeVisible();
		await expect(page.getByRole("alertdialog")).toHaveCount(0);
		await expect(editor.status).toHaveText("Saved");
		const detail = await pages.detail(pageId);
		expect(detail.publishedVersion).toBe(detail.latestVersion.version);
		expect(JSON.stringify(detail.latestVersion.content.data)).toMatch(
			new RegExp(
				`"src":"[^"]*/api/files/pages/${org.orgId}/[^/"]+/\\d+\\.jpg"`,
			),
		);
	});

	test("a photo that finishes uploading after its section was deleted comes back with Undo and Retry", async ({
		page,
		pages,
		editor,
		org,
	}) => {
		const pageId = await pages.create([
			section("gallery", [emptyPhoto("photo-1")]),
			section("find", [heading("find-title", "Find us")]),
		]);
		await editor.open(pageId);
		const release = await holdUploads(page);

		await editor.select("photo-1");
		await editor.settings.getByLabel("Upload photo").setInputFiles({
			name: "salon.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 1200, 900),
		});
		await expect(editor.status).toHaveText("Uploading…");
		await editor.select("gallery");
		await page.keyboard.press("Delete");
		await editor.deleteToast.hover();
		release();
		await expect(editor.status).not.toHaveText("Uploading…");

		await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
		await editor.select("photo-1");
		const alert = editor.settings.getByRole("alert");
		await expect(alert).toContainText("after its block was deleted");
		await alert.getByRole("button", { name: "Retry" }).click();
		await expect(alert).toHaveCount(0);
		await expect
			.poll(async () => JSON.stringify(await pages.saved(pageId)))
			.toMatch(
				new RegExp(
					`"src":"[^"]*/api/files/pages/${org.orgId}/[^/"]+/\\d+\\.jpg"`,
				),
			);
	});

	test("Back during an upload asks: Wait stays with the upload shown, Leave anyway drops it", async ({
		page,
		pages,
		editor,
	}) => {
		const pageId = await pages.create([
			section("gallery", [emptyPhoto("photo-1"), emptyPhoto("photo-2")]),
		]);
		await editor.open(pageId);
		const release = await holdUploads(page);

		await editor.select("photo-1");
		await editor.settings.getByLabel("Upload photo").setInputFiles({
			name: "salon.jpg",
			mimeType: "image/jpeg",
			buffer: await jpeg(page, 900, 1200),
		});
		await expect(editor.status).toHaveText("Uploading…");
		await editor.select("photo-2");
		await expect(editor.settings.getByText("Uploading…")).toBeHidden();
		await editor.select("photo-1");
		await expect(editor.settings.getByText("Uploading…")).toBeVisible();

		await editor.back.click();
		const prompt = page.getByRole("alertdialog");
		await expect(prompt).toContainText("A photo is still uploading");
		await prompt.getByRole("button", { name: "Wait" }).click();
		await expect(prompt).toBeHidden();
		await expect(page).toHaveURL(/\/edit$/);
		await expect(editor.status).toHaveText("Uploading…");

		await editor.back.click();
		await prompt.getByRole("button", { name: "Leave anyway" }).click();
		await expect(page).not.toHaveURL(/\/edit$/);
		release();

		expect(JSON.stringify(await pages.saved(pageId))).not.toMatch(
			/"src":"[^"]/,
		);
	});

	test.describe("crop", () => {
		test.use({ seed: "photoCrops" });

		test("an upload into a row whose photos have different shapes becomes Square, leaves them as they are and says why", async ({
			page,
			pages,
			editor,
		}) => {
			const filled = (id: string, aspect: string): Block => ({
				type: "Image",
				props: { id, src: "/logo512.png", alt: "", aspect },
			});
			const pageId = await pages.create([
				section("gallery", [
					{
						type: "Photos",
						props: {
							id: "photos",
							gap: "medium",
							phoneLayout: "stack",
							items: [
								filled("photo-1", "wide"),
								filled("photo-2", "square"),
								{
									type: "Image",
									props: { id: "photo-3", src: "", alt: "", aspect: "wide" },
								},
							],
						},
					},
				]),
			]);
			await editor.open(pageId);
			const line = (text: string) => editor.settings.getByText(text);
			const everyPhoto = line("Every photo in this row uses this shape.");

			await editor.block("photo-3").click();
			await editor.settings.getByLabel("Upload photo").setInputFiles({
				name: "salon.jpg",
				mimeType: "image/jpeg",
				buffer: await jpeg(page, 1600, 900),
			});
			await expect(
				line(
					"Set to Square because the photos in this row have different shapes.",
				),
			).toBeVisible();
			await expect(
				line("Choosing a shape sets it on every photo in this row."),
			).toBeVisible();
			await expect(everyPhoto).toBeHidden();

			await editor.save();
			const aspects = async () => {
				const [gallery] = await pages.saved(pageId);
				const [photos] = (gallery?.props["items"] ?? []) as Block[];
				return ((photos?.props["items"] ?? []) as Block[]).map(
					(photo) => photo.props["aspect"],
				);
			};
			expect(await aspects()).toEqual(["wide", "square", "square"]);

			await editor.settings.getByRole("combobox", { name: "Shape" }).click();
			await page.getByRole("option", { name: "Wide", exact: true }).click();
			await expect(everyPhoto).toBeVisible();
			await editor.save();
			expect(await aspects()).toEqual(["wide", "wide", "wide"]);
		});

		test("an Original row shows every photo whole and equally tall at the chosen Height, and smaller when the row is full, in the editor and on the live page", async ({
			page,
			pages,
			editor,
			org,
		}) => {
			const pageId = await pages.create([
				section("gallery", [
					{
						type: "Photos",
						props: {
							id: "photos",
							gap: "medium",
							phoneLayout: "row",
							height: "regular",
							items: [emptyPhoto("photo-1"), emptyPhoto("photo-2")],
						},
					},
				]),
			]);
			await editor.open(pageId);
			const upload = async (id: string, width: number, height: number) => {
				await editor.block(id).click();
				await editor.settings.getByLabel("Upload photo").setInputFiles({
					name: "salon.jpg",
					mimeType: "image/jpeg",
					buffer: await jpeg(page, width, height),
				});
				await expect(editor.block(id).locator("img:visible")).toHaveAttribute(
					"src",
					/\/api\/files\/pages\//,
				);
			};
			/** The layout sizes of `photos`, which the canvas's zoom doesn't change. */
			const sizes = (photos: Locator) =>
				photos.evaluateAll((images) =>
					(images as HTMLImageElement[]).map((image) => ({
						height: image.offsetHeight,
						ratio: image.offsetWidth / image.offsetHeight,
					})),
				);
			const expectWhole = async (
				photos: Locator,
				height: (px: number) => boolean,
			) => {
				await expect
					.poll(async () => {
						const [first, second, ...rest] = await sizes(photos);
						return (
							first !== undefined &&
							second !== undefined &&
							rest.length === 0 &&
							height(first.height) &&
							Math.abs(first.height - second.height) <= 1 &&
							Math.abs(first.ratio - 16 / 9) < 0.05 &&
							Math.abs(second.ratio - 3 / 4) < 0.05
						);
					})
					.toBe(true);
			};
			const onCanvas = editor.block("photos").locator("img:visible");

			await upload("photo-1", 1600, 900);
			await upload("photo-2", 1200, 1600);
			await editor.settings.getByRole("combobox", { name: "Shape" }).click();
			await page.getByRole("option", { name: "Original", exact: true }).click();
			await expectWhole(onCanvas, (px) => px === 256);

			await editor.breadcrumb.getByRole("button").first().click();
			for (const [name, px] of [
				["Compact", 192],
				["Tall", 320],
			] as const) {
				await editor.settings.getByText(name, { exact: true }).click();
				await expectWhole(onCanvas, (height) => height === px);
			}
			await editor.button("Phone").click();
			await expectWhole(onCanvas, (height) => height > 0 && height < 192);

			await editor.save();
			const { slug } = await pages.publish(pageId);
			await page.goto(`/${org.slug}/${slug}`);
			const live = page.getByRole("main").locator("img:visible");
			await expectWhole(live, (height) => height === 320);
			await page.setViewportSize({ width: 375, height: 800 });
			await expectWhole(live, (height) => height > 0 && height < 192);
			expect(
				await page.evaluate(
					() =>
						document.documentElement.scrollWidth <=
						document.documentElement.clientWidth,
				),
			).toBe(true);
		});

		test("the photo preview dims what the Shape crops and the line under Shape names it, together with any upload notice and not while uploading", async ({
			page,
			pages,
			editor,
		}) => {
			const pageId = await pages.create([
				section("gallery", [
					{
						type: "Image",
						props: { id: "wide-photo", src: "", alt: "", aspect: "wide" },
					},
					emptyPhoto("square-photo"),
				]),
			]);
			await editor.open(pageId);
			const shape = editor.settings.getByRole("combobox", { name: "Shape" });
			const preview = editor.settings.locator(
				'section[aria-label="Photo preview"]',
			);
			const frame = preview.locator("[data-crop]");
			const upload = async (width: number, height: number) =>
				editor.settings.getByLabel("Upload photo").setInputFiles({
					name: "salon.jpg",
					mimeType: "image/jpeg",
					buffer: await jpeg(page, width, height),
				});
			const chooseShape = async (option: string) => {
				await shape.click();
				await page.getByRole("option", { name: option, exact: true }).click();
			};
			const topAndBottom = editor.settings.getByText(
				"Wide hides the top and bottom of this photo. Choose Original to show all of it.",
			);
			const sides = editor.settings.getByText(
				"Square hides the sides of this photo. Choose Original to show all of it.",
			);
			const wideNotice = editor.settings.getByText(
				"Set to Wide for your landscape photo.",
			);

			await editor.select("wide-photo");
			const release = await holdUploads(page);
			await upload(1200, 900);
			await expect(editor.settings.getByText("Uploading…")).toBeVisible();
			await expect(preview.locator("img")).toBeVisible();
			await expect(frame).toHaveCount(0);
			await expect(topAndBottom).toBeHidden();
			release();
			await expect(editor.block("wide-photo").locator("img")).toHaveAttribute(
				"src",
				/\/api\/files\/pages\//,
			);
			await expect(shape).toContainText("Wide");
			await expect(wideNotice).toBeHidden();
			await expect(topAndBottom).toBeVisible();
			await expect(frame).toHaveAttribute("data-crop", "top and bottom");
			const shown = await preview.locator("img").boundingBox();
			const kept = await frame.boundingBox();
			if (!shown || !kept) throw new Error("no preview or frame box");
			const nearPixel = (actual: number, expected: number) =>
				expect(Math.abs(actual - expected)).toBeLessThan(1.5);
			nearPixel(kept.width, shown.width);
			nearPixel(kept.height, shown.height * 0.75);
			nearPixel(kept.y, shown.y + shown.height / 8);

			await chooseShape("Original");
			await expect(topAndBottom).toBeHidden();
			await expect(frame).toHaveCount(0);

			await upload(1600, 900);
			await expect(shape).toContainText("Wide");
			await expect(wideNotice).toBeVisible();
			await expect(frame).toHaveCount(0);
			await expect(topAndBottom).toBeHidden();

			await editor.select("square-photo");
			await upload(1200, 900);
			await expect(shape).toContainText("Wide");
			await expect(wideNotice).toBeVisible();
			await expect(frame).toHaveAttribute("data-crop", "top and bottom");
			await expect(topAndBottom).toBeVisible();
			await chooseShape("Square");
			await expect(wideNotice).toBeHidden();
			await expect(sides).toBeVisible();
			await expect(frame).toHaveAttribute("data-crop", "sides");
		});
	});

	test.describe("empty slots", () => {
		test.use({ seed: "photoSlots" });

		test("a new Photos block asks for a photo in each slot, and clicking that text selects the photo's upload", async ({
			pages,
			editor,
		}) => {
			const pageId = await pages.create([
				section("salon", [heading("salon-title", "Inside the salon")]),
			]);
			await editor.open(pageId);
			const addPhoto = editor.canvas.getByText("Add a photo", { exact: true });

			await editor.block("salon-title").click();
			await editor.drawer
				.getByRole("button", { name: "Add Photos", exact: true })
				.last()
				.click();
			await expect(editor.selected).toHaveText("Photos");
			await expect(addPhoto).toHaveCount(2);

			await addPhoto.nth(1).click();
			await expect(editor.selected).toHaveText("Photo 2");
			await expect(
				editor.settings.getByRole("button", { name: "Upload photo" }),
			).toBeVisible();
		});

		test("a photo's panel keeps the row's list with that photo marked, so both photos of a new Photos block are added from the list while the first still uploads", async ({
			page,
			pages,
			editor,
			org,
		}) => {
			const pageId = await pages.create([
				section("salon", [heading("salon-title", "Inside the salon")]),
			]);
			await editor.open(pageId);
			const stored = new RegExp(
				`/api/files/pages/${org.orgId}/[^/]+/\\d+\\.jpg$`,
			);
			const list = editor.settings.getByRole("region", {
				name: "Photos in this block",
			});
			const rows = list.getByRole("listitem");
			const canvasPhoto = editor.canvas.locator(
				'[data-puck-component^="Image-"] img',
			);
			const addFrom = async (name: string, file: string) => {
				const chooser = page.waitForEvent("filechooser");
				await list.getByRole("button", { name: `Add ${name}` }).click();
				await expect(editor.selected).toHaveText(name);
				await (await chooser).setFiles({
					name: file,
					mimeType: "image/jpeg",
					buffer: await jpeg(page, 1600, 900),
				});
			};

			await editor.block("salon-title").click();
			await editor.drawer
				.getByRole("button", { name: "Add Photos", exact: true })
				.last()
				.click();
			await expect(editor.selected).toHaveText("Photos");
			await expect(
				list.getByText(
					"Click a photo on the page, or pick one below, to add or change it.",
				),
			).toBeVisible();
			await expect(rows).toHaveText([/^Photo 1\s*Empty/, /^Photo 2\s*Empty/]);
			await expect(list.locator('[aria-current="true"]')).toHaveCount(0);

			const release = await holdUploads(page);
			await addFrom("Photo 1", "a.jpg");
			await expect(
				list.getByText(
					"Click a photo on the page, or pick one below, to add or change it.",
				),
			).toBeVisible();
			await expect(rows).toHaveText([
				/^Photo 1\s*Uploading…\s*Editing$/,
				/^Photo 2\s*Empty\s*Add$/,
			]);
			await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
			await expect(
				list.getByRole("button", { name: "Add Photo 1" }),
			).toHaveCount(0);

			await addFrom("Photo 2", "b.jpg");
			await expect(rows.nth(1)).toHaveAttribute("aria-current", "true");
			await expect(rows.nth(0)).not.toHaveAttribute("aria-current");
			await expect(rows).toHaveText([
				/^Photo 1\s*Uploading…\s*Change$/,
				/^Photo 2\s*Uploading…\s*Editing$/,
			]);
			release();

			await expect(rows).toHaveText([
				/^Photo 1\s*Change$/,
				/^Photo 2\s*Editing$/,
			]);
			for (const row of [0, 1])
				await expect(rows.nth(row).locator("img")).toHaveAttribute(
					"src",
					stored,
				);
			await expect(canvasPhoto).toHaveCount(2);
			for (const photo of [0, 1])
				await expect(canvasPhoto.nth(photo)).toHaveAttribute("src", stored);
			await expect(editor.selected).toHaveText("Photo 2");

			await editor.save();
			const [salon] = await pages.saved(pageId);
			const [, photos] = (salon?.props["items"] ?? []) as Block[];
			const saved = (photos?.props["items"] ?? []) as Block[];
			expect(saved.map((photo) => photo.props["src"])).toEqual([
				expect.stringMatching(stored),
				expect.stringMatching(stored),
			]);
			expect(saved.map((photo) => photo.props["aspect"])).toEqual([
				"wide",
				"wide",
			]);
		});

		const photosPage = (count: number) => [
			section("salon", [
				heading("salon-title", "Inside the salon"),
				{
					type: "Photos",
					props: {
						id: "photos",
						gap: "medium",
						phoneLayout: "stack",
						items: Array.from({ length: count }, (_, i) =>
							photoBlock(`photo-${i + 1}`, "/logo512.png"),
						),
					},
				},
			]),
		];
		const photoList = (editor: Editor) =>
			editor.settings.getByRole("region", { name: "Photos in this block" });
		const selectPhotos = async (editor: Editor) => {
			await editor.select("photo-1");
			await editor.button("Select parent block").click();
			await expect(editor.selected).toHaveText("Photos");
		};
		const savedPhotos = async (
			pages: { saved: (pageId: string) => Promise<Block[]> },
			pageId: string,
		) => {
			const [salon] = await pages.saved(pageId);
			const [, photos] = (salon?.props["items"] ?? []) as Block[];
			return (photos?.props["items"] ?? []) as Block[];
		};

		test("Add another photo appends an empty photo and opens the file picker for it; one Undo takes the slot back, and a picked file fills it in the row's shape", async ({
			page,
			pages,
			editor,
			org,
		}) => {
			const pageId = await pages.create(photosPage(2));
			await editor.open(pageId);
			const stored = new RegExp(
				`/api/files/pages/${org.orgId}/[^/]+/\\d+\\.jpg$`,
			);
			const list = photoList(editor);
			const rows = list.getByRole("listitem");
			const addAnother = list.getByRole("button", {
				name: "Add another photo",
			});
			const emptySlot = editor.canvas.getByText("Add a photo", { exact: true });

			await selectPhotos(editor);
			await expect(rows).toHaveText([/^Photo 1\s*Change/, /^Photo 2\s*Change/]);

			const cancelled = page.waitForEvent("filechooser");
			await addAnother.click();
			await cancelled;
			await expect(editor.selected).toHaveText("Photo 3");
			await expect(emptySlot).toHaveCount(1);
			await editor.button("Select parent block").click();
			await expect(rows).toHaveText([
				/^Photo 1\s*Change/,
				/^Photo 2\s*Change/,
				/^Photo 3\s*Empty/,
			]);

			await editor.button("Undo").click();
			await expect(emptySlot).toHaveCount(0);
			await expect(rows).toHaveCount(2);

			const chooser = page.waitForEvent("filechooser");
			await addAnother.click();
			await expect(editor.selected).toHaveText("Photo 3");
			await (await chooser).setFiles({
				name: "salon.jpg",
				mimeType: "image/jpeg",
				buffer: await jpeg(page, 1600, 900),
			});
			await expect(
				editor.canvas.locator('[data-puck-component^="Image-"] img'),
			).toHaveAttribute("src", stored);
			await expect(emptySlot).toHaveCount(0);

			await editor.save();
			const saved = await savedPhotos(pages, pageId);
			expect(saved.map((photo) => photo.props.id)).toEqual([
				"photo-1",
				"photo-2",
				expect.stringMatching(/^Image-/),
			]);
			expect(saved[2]?.props["src"]).toMatch(stored);
			expect(saved.map((photo) => photo.props["aspect"])).toEqual([
				"square",
				"square",
				"square",
			]);
		});

		test.describe("removing", () => {
			test.use({ seed: "photoRemoves" });

			test("with a photo selected, removing another photo from the list keeps that photo selected, and removing the selected one selects Photos", async ({
				pages,
				editor,
			}) => {
				const pageId = await pages.create(photosPage(3));
				await editor.open(pageId);
				const list = photoList(editor);
				const rows = list.getByRole("listitem");
				const ids = async () =>
					(await savedPhotos(pages, pageId)).map((photo) => photo.props.id);

				await editor.select("photo-2");
				await expect(editor.selected).toHaveText("Photo 2");
				await expect(rows).toHaveText([
					/^Photo 1\s*Change/,
					/^Photo 2\s*Editing/,
					/^Photo 3\s*Change/,
				]);

				await list.getByRole("button", { name: "Remove Photo 1" }).click();
				await expect(editor.deleteToast).toContainText("Deleted Photo 1");
				await expect.poll(ids).toEqual(["photo-2", "photo-3"]);
				await expect(editor.selected).toHaveText("Photo 1");
				await expect(rows).toHaveText([
					/^Photo 1\s*Editing/,
					/^Photo 2\s*Change/,
				]);
				await expect(rows.nth(0)).toHaveAttribute("aria-current", "true");
				await expect(
					list.getByRole("button", { name: "Remove Photo 1" }),
				).toBeFocused();

				await list.getByRole("button", { name: "Remove Photo 1" }).click();
				await expect.poll(ids).toEqual(["photo-3"]);
				await expect(editor.selected).toHaveText("Photos");
				await expect(rows).toHaveText([/^Photo 1\s*Change/]);
				await expect(
					list.getByRole("button", { name: "Change Photo 1" }),
				).toBeFocused();

				await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
				await expect(rows).toHaveCount(2);
				await expect.poll(ids).toEqual(["photo-2", "photo-3"]);
				await expect(editor.block("photo-2")).toBeVisible();
			});

			test("Remove Photo N deletes it with the toast's Undo, keeps Photos selected and focus in the list, never removes the last photo, and Add stops at 8", async ({
				page,
				pages,
				editor,
			}) => {
				const pageId = await pages.create(photosPage(3));
				await editor.open(pageId);
				const list = photoList(editor);
				const rows = list.getByRole("listitem");
				const removeButtons = list.getByRole("button", {
					name: /^Remove Photo/,
				});
				const ids = async () =>
					(await savedPhotos(pages, pageId)).map((photo) => photo.props.id);

				await selectPhotos(editor);
				await list.getByRole("button", { name: "Remove Photo 1" }).click();
				await expect(editor.deleteToast).toContainText("Deleted Photo 1");
				await expect(editor.selected).toHaveText("Photos");
				await expect(rows).toHaveText([
					/^Photo 1\s*Change/,
					/^Photo 2\s*Change/,
				]);
				await expect(
					list.getByRole("button", { name: "Remove Photo 1" }),
				).toBeFocused();
				await expect(editor.block("photo-1")).toHaveCount(0);
				await expect.poll(ids).toEqual(["photo-2", "photo-3"]);

				await editor.deleteToast.getByRole("button", { name: "Undo" }).click();
				await expect(rows).toHaveCount(3);
				await expect(removeButtons).toHaveCount(3);
				await expect.poll(ids).toEqual(["photo-1", "photo-2", "photo-3"]);

				await list.getByRole("button", { name: "Remove Photo 3" }).click();
				await expect(
					list.getByRole("button", { name: "Remove Photo 2" }),
				).toBeFocused();
				await list.getByRole("button", { name: "Remove Photo 2" }).click();
				await expect(
					list.getByRole("button", { name: "Change Photo 1" }),
				).toBeFocused();
				await expect(editor.selected).toHaveText("Photos");
				await expect(rows).toHaveText([/^Photo 1\s*Change/]);
				await expect(removeButtons).toHaveCount(0);
				await expect.poll(ids).toEqual(["photo-1"]);

				const fullId = await pages.create(photosPage(7), "Gallery");
				await editor.open(fullId);
				await selectPhotos(editor);
				const chooser = page.waitForEvent("filechooser");
				await list.getByRole("button", { name: "Add another photo" }).click();
				await chooser;
				await editor.button("Select parent block").click();
				await expect(rows).toHaveCount(8);
				await expect(
					list.getByRole("button", { name: "Add another photo" }),
				).toHaveCount(0);
				await expect(
					list.getByText("A Photos block holds up to 8 photos."),
				).toBeVisible();
			});
		});
	});
});

test.describe("links", () => {
	test.use({ seed: "links" });

	test("a Button opens one service's booking and another opens another page, all by clicks, and the live page links to both", async ({
		page,
		context,
		org,
		pages,
		addService,
		editor,
	}) => {
		await addService("Beard trim");
		const colouring = await addService("Colouring");
		const aboutId = await pages.create(
			[section("about", [heading("about-title", "About the salon")])],
			"About us",
		);
		await pages.publish(aboutId);
		const homeId = await pages.create(welcome());
		await editor.open(homeId);

		const linkOpens = editor.settings.getByRole("combobox", {
			name: "Link opens",
		});
		const choose = async (combobox: string, option: string) => {
			await editor.settings
				.getByRole("combobox", { name: combobox, exact: true })
				.click();
			await page.getByRole("option", { name: option, exact: true }).click();
		};
		const addButton = async (label: string) => {
			await editor.drawer
				.getByRole("button", { name: "Add Button", exact: true })
				.last()
				.click();
			await expect(editor.selected).toHaveText("Button");
			await editor.settings.getByLabel("Label", { exact: true }).fill(label);
		};

		await editor.block("title").click();
		await addButton("Book colouring");
		await choose("Link opens", "One service's booking");
		await choose("Service", "Colouring");
		await expect(linkOpens).toContainText("Booking: Colouring");

		await addButton("About the salon");
		await choose("Link opens", "Another page");
		await choose("Page", "About us");
		await expect(linkOpens).toContainText("Another page: About us");

		await editor.save();
		const [intro] = await pages.saved(homeId);
		const [, booking, about] = (intro?.props["items"] ?? []) as Block[];
		expect(outline(intro ? [intro] : [])).toEqual([
			{ Section: ["Heading", "Button", "Button"] },
		]);
		expect(booking?.props["href"]).toBe(`book?service=${colouring}`);
		expect(about?.props["href"]).toBe(`page:${aboutId}`);

		await page.reload();
		await expect(editor.status).toHaveText("Saved");
		await editor.select(booking?.props.id ?? "");
		await expect(linkOpens).toContainText("Booking: Colouring");
		await editor.select(about?.props.id ?? "");
		await expect(linkOpens).toContainText("Another page: About us");

		await editor.button("Publish").click();
		await expect(editor.pageState).toHaveText("Live");
		const live = await context.newPage();
		const home = await pages.detail(homeId);
		const aboutSlug = (await pages.detail(aboutId)).slug;
		await live.goto(`/${org.slug}/${home.slug}`);
		await expect(
			live.getByRole("link", { name: "Book colouring" }),
		).toHaveAttribute("href", `/${org.slug}/book?service=${colouring}`);
		await expect(
			live.getByRole("link", { name: "About the salon" }),
		).toHaveAttribute("href", `/${org.slug}/${aboutSlug}`);
	});
});

test.describe("accessibility names", () => {
	test.use({ seed: "accessibility" });

	const galleryPage = () => [
		section("gallery", [
			{
				type: "Photos",
				props: {
					id: "gallery-photos",
					gap: "medium",
					phoneLayout: "stack",
					items: [
						photoBlock("photo-1", "/logo512.png"),
						photoBlock("photo-2", ""),
					],
				},
			},
		]),
	];

	test("the Add panel exposes each block's Add button once, and canvas block wrappers carry accessible names", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(galleryPage());
		await editor.open(pageId);

		await expect(
			editor.drawer.getByRole("button", { name: "Add Photos", exact: true }),
		).toHaveCount(1);
		const hiddenAdd = editor.drawer.locator(
			'[aria-hidden="true"] button[aria-label="Add Photos"]',
		);
		await expect(hiddenAdd).toHaveCount(1);
		expect(
			await hiddenAdd.evaluate((button: HTMLElement) => {
				button.focus();
				return document.activeElement === button;
			}),
		).toBe(false);

		await expect(editor.block("gallery-photos")).toHaveAttribute(
			"aria-label",
			"Photos",
		);
		await expect(editor.block("photo-1")).toHaveAttribute(
			"aria-label",
			"Photo 1",
		);
		await expect(editor.block("photo-2")).toHaveAttribute(
			"aria-label",
			"Photo 2",
		);
	});

	test("blocks added while editing get names too", async ({
		pages,
		editor,
	}) => {
		const pageId = await pages.create(galleryPage());
		await editor.open(pageId);

		await editor.drawer
			.getByRole("button", { name: "Add Photos", exact: true })
			.click();
		await expect(
			editor.canvas.locator('[data-puck-component][aria-label="Photos"]'),
		).toHaveCount(2);
		await expect(
			editor.canvas.locator("[data-puck-component]:not([aria-label])"),
		).toHaveCount(0);
	});
});
