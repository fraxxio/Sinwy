import {
	API_ERROR_CODES,
	type BlockNode,
	type PageDetailDto,
} from "@sinwy/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import {
	discardDraft,
	pageKeys,
	publishPage,
	storePage,
	unpublishPage,
} from "#/modules/org-dashboard/lib/page-queries";
import { useUnwrapWrite } from "#/modules/org-dashboard/lib/service-queries";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "#/shared/components/ui/alert-dialog";
import { toast } from "#/shared/components/ui/toast";
import { PublishIssuesDialog } from "../page-editor/PublishIssuesDialog";
import {
	type LinkDestinations,
	type PublishIssue,
	publishIssues,
} from "../page-editor/publish-checks";

type WriteAction = "publish" | "unpublish" | "update" | "discard";

const WRITE_TOASTS: Record<WriteAction, string> = {
	publish: "Page published",
	unpublish: "Page unpublished",
	update: "Changes published",
	discard: "Changes discarded",
};

export type PagePublishingActions = {
	pending: boolean;
	/** Publishes the draft (or the page, if it is a draft) after checking its links. */
	publish: (action: "publish" | "update") => void;
	unpublish: () => void;
	/** Asks before dropping the draft. */
	discard: () => void;
	/** The issue check and discard confirmation; render once. */
	dialogs: ReactNode;
};

export function usePagePublishing({
	organization,
	page,
	destinations,
}: {
	organization: { id: string; slug: string };
	page: PageDetailDto;
	destinations: LinkDestinations;
}): PagePublishingActions {
	const queryClient = useQueryClient();
	const unwrap = useUnwrapWrite();
	const [confirmingDiscard, setConfirmingDiscard] = useState(false);
	const [checked, setChecked] = useState<{
		action: "publish" | "update";
		issues: PublishIssue[];
	} | null>(null);

	const write = useMutation({
		mutationFn: async (action: WriteAction) => {
			const base = { baseVersion: page.latestVersion.version };
			const res = await (action === "unpublish"
				? unpublishPage(organization.id, page.id)
				: action === "discard"
					? discardDraft(organization.id, page.id, base)
					: publishPage(organization.id, page.id, base));
			if (
				!res.isSuccess &&
				(res.code === API_ERROR_CODES.PAGE_VERSION_CONFLICT ||
					res.code === API_ERROR_CODES.PAGE_NOT_PUBLISHED)
			) {
				await queryClient.invalidateQueries({
					queryKey: pageKeys.detail(organization.id, page.id),
				});
				throw new Error(
					"This page changed somewhere else. It now shows the latest version; check it and try again.",
				);
			}
			return unwrap(res);
		},
		onSuccess: async (saved, action) => {
			await storePage(queryClient, organization.id, saved);
			toast.add({
				type: "success",
				title: WRITE_TOASTS[action],
				timeout: 4_000,
			});
		},
		onSettled: () => {
			setConfirmingDiscard(false);
			setChecked(null);
		},
		onError: (error) => {
			if (error.message)
				toast.add({ type: "error", title: error.message, timeout: 6_000 });
		},
	});

	const publish = (action: "publish" | "update") => {
		const issues = publishIssues(
			page.latestVersion.content.data.content as BlockNode[],
			destinations,
		);
		if (issues.length > 0) setChecked({ action, issues });
		else write.mutate(action);
	};

	const dialogs = (
		<>
			<PublishIssuesDialog
				issues={checked?.issues ?? []}
				busy={write.isPending}
				onCancel={() => setChecked(null)}
				onPublish={() => checked && write.mutate(checked.action)}
				footer={
					<Link
						to="/dashboard/$organizationSlug/pages/$id/edit"
						params={{ organizationSlug: organization.slug, id: page.id }}
						className="w-fit text-primary text-sm underline underline-offset-4"
					>
						Open the editor
					</Link>
				}
			/>

			<AlertDialog
				open={confirmingDiscard}
				onOpenChange={(open) => !write.isPending && setConfirmingDiscard(open)}
			>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Discard unpublished changes?</AlertDialogTitle>
						<AlertDialogDescription>
							The page goes back to what's live now. Every change since you last
							published is dropped. The live page doesn't change.
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={write.isPending}>
							Cancel
						</AlertDialogCancel>
						<AlertDialogAction
							variant="destructive"
							disabled={write.isPending}
							onClick={() => write.mutate("discard")}
						>
							{write.isPending ? "Discarding…" : "Discard changes"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	);

	return {
		pending: write.isPending,
		publish,
		unpublish: () => write.mutate("unpublish"),
		discard: () => setConfirmingDiscard(true),
		dialogs,
	};
}
