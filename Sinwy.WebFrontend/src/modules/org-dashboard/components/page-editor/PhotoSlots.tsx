import type { BlockNode } from "@sinwy/shared";
import { PlusIcon, Trash2Icon } from "lucide-react";
import { use, useEffect, useRef, useSyncExternalStore } from "react";
import { Button } from "#/shared/components/ui/button";
import { listedPhotos } from "./block-actions";
import { usePuck } from "./editor-config";
import { EditorUploadsContext, useWriteImage } from "./image-field";
import { PANEL_PHOTO_LIMIT, photoSlots } from "./images";
import { isBusy, type UploadView } from "./uploads";
import { useBlockActions } from "./use-block-actions";

const noUploads = () => () => {};

const uploadNote = (view: UploadView | null | undefined) => {
	if (isBusy(view)) return "Uploading…";
	return view?.status === "failed" ? "Upload failed" : "";
};

/**
 * With a Photos block or one of its photos selected: how to fill its photos, a row per photo that selects or removes
 * it, and a button that adds one. Adding opens the file picker; its input stays mounted once the selection moves to
 * that photo, so the upload lands there.
 */
export function PhotoSlots() {
	const content = usePuck((s) => s.appState.data.content as BlockNode[]);
	const selector = usePuck((s) => s.appState.ui.itemSelector);
	const actions = useBlockActions();
	const uploads = use(EditorUploadsContext);
	const write = useWriteImage();
	const fileInput = useRef<HTMLInputElement>(null);
	const target = useRef<string | null>(null);
	const list = useRef<HTMLUListElement>(null);
	const refocusRow = useRef<number | null>(null);

	const upload = (file: File) => {
		const id = target.current;
		if (!uploads || !id) return;
		void uploads.pick(`${id}:src`, file, (src, shape) =>
			write(id, "src", src, shape),
		);
	};

	const pick = (id: string) => {
		if (!uploads) return;
		target.current = id;
		fileInput.current?.click();
	};

	const listed = listedPhotos(content, selector);
	const photos = listed?.photos;
	const slots = photos && photoSlots(photos);
	const count = slots?.length ?? 0;
	// One string for the whole list, so a row's upload state rerenders only when some row's state changes
	const notes = useSyncExternalStore(uploads?.subscribe ?? noUploads, () =>
		(slots ?? [])
			.map((slot) => uploadNote(uploads?.view(`${slot.id}:src`)))
			.join("\n"),
	).split("\n");

	// The Remove button leaves with its row, so focus moves to the row now in its place, or past a row with no button
	useEffect(() => {
		const index = refocusRow.current;
		refocusRow.current = null;
		if (index === null || !count) return;
		const row = list.current?.children[Math.min(index, count - 1)];
		const button =
			row?.querySelector<HTMLButtonElement>("button:last-of-type") ??
			list.current?.parentElement?.querySelector<HTMLButtonElement>(
				":scope > button",
			);
		button?.focus();
	}, [count]);

	return (
		<>
			<input
				ref={fileInput}
				type="file"
				accept="image/*"
				aria-label="Photo to add"
				className="hidden"
				onChange={(event) => {
					const file = event.currentTarget.files?.[0];
					event.currentTarget.value = "";
					if (file) upload(file);
				}}
			/>
			{slots && (
				<section
					aria-label="Photos in this block"
					className="grid gap-3 border-(--line-soft) border-b p-4"
				>
					<p className="text-muted-foreground text-sm">
						Click a photo on the page, or pick one below, to add or change it.
					</p>
					<ul ref={list} className="grid gap-2">
						{slots.map((slot, index) => {
							const name = `Photo ${slot.number}`;
							const note = notes[index] || (slot.src ? "" : "Empty");
							const busy = note === "Uploading…";
							const action = slot.src || busy ? "Change" : "Add";
							const current = slot.id === listed?.current;
							return (
								<li
									key={slot.id}
									aria-current={current || undefined}
									className="flex h-10 items-center gap-3 text-sm"
								>
									<span className="w-16 shrink-0 font-medium">{name}</span>
									{slot.src && (
										<img
											src={slot.src}
											alt=""
											className="size-10 rounded-md border border-(--line-soft) object-cover"
										/>
									)}
									{note && (
										<span className="text-muted-foreground">{note}</span>
									)}
									{current ? (
										<span className="ml-auto font-medium">Editing</span>
									) : (
										<Button
											variant="outline"
											size="xs"
											className="ml-auto"
											aria-label={`${action} ${name}`}
											onClick={() => {
												if (action === "Add") pick(slot.id);
												actions.show(slot.id);
											}}
										>
											{action}
										</Button>
									)}
									{slots.length > 1 && (
										<Button
											variant="ghost"
											size="icon-xs"
											aria-label={`Remove ${name}`}
											onClick={() => {
												refocusRow.current = index;
												actions.removePhoto(slot.id);
											}}
										>
											<Trash2Icon aria-hidden />
										</Button>
									)}
								</li>
							);
						})}
					</ul>
					{slots.length < PANEL_PHOTO_LIMIT ? (
						<Button
							variant="outline"
							size="sm"
							className="justify-self-start"
							onClick={() => {
								const id = actions.addPhoto(photos.props.id);
								if (id) pick(id);
							}}
						>
							<PlusIcon aria-hidden data-icon="inline-start" />
							Add another photo
						</Button>
					) : (
						<p className="text-muted-foreground text-sm">
							A Photos block holds up to {PANEL_PHOTO_LIMIT} photos.
						</p>
					)}
				</section>
			)}
		</>
	);
}
