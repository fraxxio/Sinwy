import type { PageDetailDto } from "@sinwy/shared";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { ExternalLinkIcon, InfoIcon } from "lucide-react";
import { pagesQuery } from "#/modules/org-dashboard/lib/page-queries";
import {
	PAGE_STATE_BADGES,
	PAGE_STATE_LABELS,
	pageState,
	publicPagePath,
} from "#/modules/org-dashboard/lib/pages";
import { SettingsSection } from "#/shared/components/SettingsSection";
import { UpgradeAction } from "#/shared/components/UpgradePrompt";
import {
	Alert,
	AlertDescription,
	AlertTitle,
} from "#/shared/components/ui/alert";
import { Badge } from "#/shared/components/ui/badge";
import { Button } from "#/shared/components/ui/button";
import { Label } from "#/shared/components/ui/label";
import { Switch } from "#/shared/components/ui/switch";
import type { PagePublishingActions } from "./use-page-publishing";

export function PageStateBadge({ page }: { page: PageDetailDto }) {
	const state = pageState(page);
	return (
		<Badge variant={PAGE_STATE_BADGES[state]}>{PAGE_STATE_LABELS[state]}</Badge>
	);
}

/** Publish or drop the draft of a published page; renders nothing without one. */
export function DraftActions({
	page,
	publishing,
}: {
	page: PageDetailDto;
	publishing: PagePublishingActions;
}) {
	if (page.status !== "published" || !page.hasUnpublishedChanges) return null;
	return (
		<>
			<Button
				type="button"
				variant="ghost"
				disabled={publishing.pending}
				onClick={publishing.discard}
			>
				Discard changes
			</Button>
			<Button
				type="button"
				variant="outline"
				disabled={publishing.pending}
				onClick={() => publishing.publish("update")}
			>
				Publish changes
			</Button>
		</>
	);
}

export function PagePublishing({
	organization,
	page,
	publishing,
}: {
	organization: { id: string; slug: string };
	page: PageDetailDto;
	/** Absent for members who can't publish. */
	publishing: PagePublishingActions | undefined;
}) {
	const usage = useQuery(pagesQuery(organization.id)).data?.usage;
	const state = pageState(page);
	const path = publicPagePath(organization.slug, page.slug);
	const published = page.status === "published";

	return (
		<SettingsSection
			id="publishing"
			title="Publishing"
			description="A published page is public at its address. Edits stay private until you publish them."
			action={<PageStateBadge page={page} />}
		>
			{publishing && (
				<div className="flex items-center gap-3">
					<Switch
						id="page-published"
						checked={published}
						disabled={publishing.pending}
						onCheckedChange={(on) =>
							on ? publishing.publish("publish") : publishing.unpublish()
						}
					/>
					<Label htmlFor="page-published">Published</Label>
				</div>
			)}

			{published && page.publishedAt && (
				<p className="text-muted-foreground text-sm">
					{`Published ${formatDistanceToNow(page.publishedAt, { addSuffix: true })}.`}
				</p>
			)}

			{page.live && (
				<a
					href={path}
					target="_blank"
					rel="noreferrer"
					className="inline-flex w-fit items-center gap-1 text-sm hover:underline"
				>
					{path}
					<ExternalLinkIcon className="size-3.5" aria-hidden />
					<span className="sr-only">(opens in a new tab)</span>
				</a>
			)}

			{state === "not-live" && (
				<Alert className="rounded-md">
					<InfoIcon />
					<AlertTitle>
						Published, not live: over your plan's page limit
					</AlertTitle>
					<AlertDescription className="grid gap-3">
						<p>
							Your plan keeps only its oldest{" "}
							{usage
								? `${usage.limit} published ${usage.limit === 1 ? "page" : "pages"}`
								: "published pages"}{" "}
							online. This one comes back once an older page is deleted or
							unpublished, or after an upgrade.
						</p>
						<div>
							<UpgradeAction />
						</div>
					</AlertDescription>
				</Alert>
			)}
		</SettingsSection>
	);
}
