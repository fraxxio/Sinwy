import { hasPermission, type PageDetailDto } from "@sinwy/shared";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import type { LinkDestinations } from "#/modules/org-dashboard/components/page-editor/publish-checks";
import { DeletePageButton } from "#/modules/org-dashboard/components/pages/DeletePageButton";
import { PageContentSummary } from "#/modules/org-dashboard/components/pages/PageContentSummary";
import { PageDetailsForm } from "#/modules/org-dashboard/components/pages/PageDetailsForm";
import {
	DraftActions,
	PagePublishing,
	PageStateBadge,
} from "#/modules/org-dashboard/components/pages/PagePublishing";
import { usePagePublishing } from "#/modules/org-dashboard/components/pages/use-page-publishing";
import {
	pageQuery,
	pagesQuery,
} from "#/modules/org-dashboard/lib/page-queries";
import { servicesQuery } from "#/modules/org-dashboard/lib/service-queries";
import { ContentBox } from "#/shared/components/ContentBox";
import { PageHeader } from "#/shared/components/PageHeader";
import { FieldError } from "#/shared/components/ui/field";
import { Skeleton } from "#/shared/components/ui/skeleton";

export const Route = createFileRoute(
	"/dashboard/$organizationSlug/_shell/pages/$id/",
)({
	component: PageDetailPage,
});

function PageDetailPage() {
	const { id } = Route.useParams();
	const { organization, member } = Route.useRouteContext();
	const canWrite = hasPermission(member.roles, "pages:write");
	const page = useQuery(pageQuery(organization.id, id));
	const services = useQuery({
		...servicesQuery(organization.id),
		enabled: canWrite,
		select: (list) => list.filter((service) => service.isActive),
	});
	const otherLivePages = useQuery({
		...pagesQuery(organization.id),
		enabled: canWrite,
		select: (list) => list.items.filter((item) => item.live && item.id !== id),
	});

	if (
		page.isPending ||
		(canWrite && (services.isPending || otherLivePages.isPending))
	)
		return (
			<>
				<PageHeader title="Page" />
				<ContentBox>
					<Skeleton className="h-96 max-w-3xl rounded-md" />
				</ContentBox>
			</>
		);
	if (page.isError)
		return (
			<>
				<PageHeader title="Page" />
				<ContentBox>
					<FieldError>{page.error.message}</FieldError>
				</ContentBox>
			</>
		);

	return (
		<PageDetail
			organization={organization}
			page={page.data}
			canWrite={canWrite}
			destinations={{
				services: services.data ?? [],
				pages: otherLivePages.data ?? [],
			}}
		/>
	);
}

function PageDetail({
	organization,
	page,
	canWrite,
	destinations,
}: {
	organization: { id: string; slug: string };
	page: PageDetailDto;
	canWrite: boolean;
	destinations: LinkDestinations;
}) {
	const publishing = usePagePublishing({ organization, page, destinations });

	return (
		<>
			<PageHeader
				title={page.title}
				badge={<PageStateBadge page={page} />}
				action={
					canWrite && (
						<div className="flex flex-wrap items-center gap-2">
							<DraftActions page={page} publishing={publishing} />
							<DeletePageButton organization={organization} page={page} />
						</div>
					)
				}
			/>
			<ContentBox className="divide-y">
				<PagePublishing
					organization={organization}
					page={page}
					publishing={canWrite ? publishing : undefined}
				/>
				<PageContentSummary
					organizationSlug={organization.slug}
					page={page}
					canWrite={canWrite}
				/>
				<PageDetailsForm
					key={page.id}
					organization={organization}
					page={page}
					readOnly={!canWrite}
				/>
			</ContentBox>
			{canWrite && publishing.dialogs}
		</>
	);
}
