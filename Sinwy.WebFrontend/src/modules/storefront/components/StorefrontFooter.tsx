import { Link } from "@tanstack/react-router";
import SinwyLogo from "#/shared/components/SinwyLogo";

export function StorefrontFooter() {
	return (
		<footer className="border-t border-(--line) text-(--sea-ink-soft)">
			<div className="page-wrap flex items-center gap-2 py-5 text-sm">
				<Link to="/" className="text-(--sea-ink)">
					<SinwyLogo className="h-5 w-auto" />
				</Link>
				<span>Powered by Sinwy</span>
			</div>
		</footer>
	);
}
