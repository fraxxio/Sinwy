import type { OrganizationBrandingDto } from "../organization/OrganizationBranding";
import type { PublicServiceDto } from "../service/Service";
import type { PageDocument } from "./PageDocument";

export const PAGE_STATUSES = ["draft", "published"] as const;

export type PageStatus = (typeof PAGE_STATUSES)[number];

export const PAGE_LIMITS = {
	title: 100,
	slug: 60,
	seoTitle: 70,
	seoDescription: 160,
} as const;

/** Static routes under `/<orgSlug>/` that a page can't take. */
export const RESERVED_PAGE_SLUGS = ["book", "s"] as const;

export type PageUsageDto = { used: number; limit: number };

/** An uploaded page image; `usage` is the organization's image storage in bytes. */
export type PageImageDto = { src: string; usage: PageUsageDto };

export type PageListItemDto = {
	id: string;
	title: string;
	slug: string;
	status: PageStatus;
	/** Published and inside the plan's served set, so the public URL answers. */
	live: boolean;
	/** Published, with a draft whose content differs from the published version. */
	hasUnpublishedChanges: boolean;
	updatedAt: string;
	publishedAt: string | null;
};

export type PageListDto = {
	items: PageListItemDto[];
	usage: PageUsageDto;
};

export type PageVersionDto = {
	version: number;
	content: PageDocument;
	/** When this checkpoint started; saves within the checkpoint move `savedAt`. */
	createdAt: string;
	savedAt: string;
};

export type PageDetailDto = PageListItemDto & {
	seoTitle: string | null;
	seoDescription: string | null;
	createdAt: string;
	latestVersion: PageVersionDto;
	publishedVersion: number | null;
};

/** What anyone can read of a live page; never the draft. */
export type PublicPageDto = {
	organization: {
		name: string;
		slug: string;
		/** ISO 3166-1 alpha-2; prices are written in its locale. */
		country: string | null;
		branding: OrganizationBrandingDto;
	};
	title: string;
	/** Already resolved: falls back to the page title and the organization tagline. */
	seoTitle: string;
	seoDescription: string | null;
	content: PageDocument;
	/** The organization's public services, only when the page has a Services block; otherwise empty. */
	services: PublicServiceDto[];
};
