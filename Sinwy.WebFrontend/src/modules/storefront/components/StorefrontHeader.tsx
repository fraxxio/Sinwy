import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { storefrontQuery } from "#/modules/storefront/lib/storefront-queries";
import { Button } from "#/shared/components/ui/button";

export function StorefrontHeader({ slug }: { slug: string }) {
	const { data } = useSuspenseQuery(storefrontQuery(slug));
	if (!data) return null;

	const { organization, pages } = data;

	return (
		<header className="sticky top-0 z-50 border-b border-(--line) bg-(--header-bg) backdrop-blur-lg">
			<nav className="page-wrap flex h-(--header-h) items-center gap-x-3">
				<div className="flex flex-1">
					{organization.logo && (
						<Link
							to="/$organizationSlug/book"
							params={{ organizationSlug: slug }}
							className="shrink-0"
						>
							<img
								src={organization.logo}
								alt={organization.name}
								className="h-8 w-auto"
							/>
						</Link>
					)}
				</div>
				<div className="flex items-center gap-x-2">
					{pages.map((page) => (
						<Link
							key={page.slug}
							to="/$organizationSlug/$pageSlug"
							params={{ organizationSlug: slug, pageSlug: page.slug }}
							className="nav-link hidden sm:inline-flex"
						>
							{page.title}
						</Link>
					))}
					<Button
						size="sm"
						nativeButton={false}
						render={
							<Link
								to="/$organizationSlug/book"
								params={{ organizationSlug: slug }}
							/>
						}
					>
						Book now
					</Button>
				</div>
			</nav>
		</header>
	);
}
