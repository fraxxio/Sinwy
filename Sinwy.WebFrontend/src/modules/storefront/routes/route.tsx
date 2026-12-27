import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Outlet } from "@tanstack/react-router";
import { StorefrontFooter } from "#/modules/storefront/components/StorefrontFooter";
import { StorefrontHeader } from "#/modules/storefront/components/StorefrontHeader";
import { storefrontQuery } from "#/modules/storefront/lib/storefront-queries";
import { brandAttributes } from "#/shared/lib/branding";

export const Route = createFileRoute("/$organizationSlug")({
	staticData: { appShell: true },
	loader: async ({ params, context }) => {
		await context.queryClient.ensureQueryData(
			storefrontQuery(params.organizationSlug),
		);
	},
	component: StorefrontLayout,
});

function StorefrontLayout() {
	const { organizationSlug: slug } = Route.useParams();
	const { data } = useSuspenseQuery(storefrontQuery(slug));

	const attrs = data ? brandAttributes(data.organization.branding) : {};

	return (
		<div className="flex min-h-svh flex-col" {...attrs}>
			<StorefrontHeader slug={slug} />
			<main className="page-wrap w-full flex-1 py-10">
				<Outlet />
			</main>
			<StorefrontFooter />
		</div>
	);
}
