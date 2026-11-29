import {
	PAGE_LIMITS,
	type PageDetailDto,
	type PageListItemDto,
	type PageUsageDto,
	RESERVED_PAGE_SLUGS,
} from "@sinwy/shared";

const reserved: readonly string[] = RESERVED_PAGE_SLUGS;

// letters NFKD leaves whole
const FOLDED: Record<string, string> = {
	ß: "ss",
	æ: "ae",
	œ: "oe",
	ø: "o",
	ł: "l",
	đ: "d",
	ð: "d",
	þ: "th",
};

/** A page address from its title: "Über uns!" → "uber-uns"; a reserved word gets "-page". */
export function slugFromTitle(title: string) {
	const slug = title
		.toLowerCase()
		.replace(/[ßæœøłđðþ]/g, (letter) => FOLDED[letter] ?? letter)
		.normalize("NFKD")
		.replace(/\p{M}/gu, "")
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-/, "")
		.slice(0, PAGE_LIMITS.slug)
		.replace(/-$/, "");
	return reserved.includes(slug) ? `${slug}-page` : slug;
}

export type PageState = "live" | "changed" | "not-live" | "draft";

/** Over the limit wins over a pending draft: the owner first needs to know the page is offline. */
export const pageState = (
	page: Pick<PageListItemDto, "status" | "live" | "hasUnpublishedChanges">,
): PageState =>
	page.status === "draft"
		? "draft"
		: !page.live
			? "not-live"
			: page.hasUnpublishedChanges
				? "changed"
				: "live";

export const PAGE_STATE_LABELS: Record<PageState, string> = {
	live: "Published",
	changed: "Changes not live yet",
	"not-live": "Published, not live",
	draft: "Draft",
};

export const PAGE_STATE_BADGES = {
	live: "secondary",
	changed: "outline",
	"not-live": "destructive",
	draft: "outline",
} as const satisfies Record<PageState, string>;

/** What the editor tells the owner: whether what they see is public, counting edits not saved yet. */
export const editorPageState = (
	page: Pick<PageDetailDto, "status" | "live" | "hasUnpublishedChanges">,
	unsaved: boolean,
): PageState => {
	const state = pageState(page);
	return state === "live" && unsaved ? "changed" : state;
};

export const EDITOR_PAGE_STATE_LABELS: Record<PageState, string> = {
	draft: "Draft, not public",
	live: "Live",
	changed: "Changes not live yet",
	"not-live": "Published, not live",
};

export const isAtPageLimit = (usage: PageUsageDto) => usage.used >= usage.limit;

/** The public address; the storefront is the organization's homepage. */
export const publicPagePath = (organizationSlug: string, pageSlug: string) =>
	`/${organizationSlug}/${pageSlug}`;
