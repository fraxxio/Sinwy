import type { BlockNode } from "@sinwy/shared";
import { use, useRef } from "react";
import { Button } from "#/shared/components/ui/button";
import { usePuck } from "./editor-config";
import { EditorUploadsContext, useWriteImage } from "./image-field";
import { photoSlots } from "./images";
import { useBlockActions } from "./use-block-actions";

/**
 * With a Photos block selected: how to fill its photos, and a row per photo that selects it. "Add" also opens the
 * file picker; its input stays mounted once the selection moves to that photo, so the upload lands there.
 */
export function PhotoSlots() {
	const selected = usePuck((s) => s.selectedItem);
	const actions = useBlockActions();
	const uploads = use(EditorUploadsContext);
	const write = useWriteImage();
	const fileInput = useRef<HTMLInputElement>(null);
	const target = useRef<string | null>(null);

	const upload = (file: File) => {
		const id = target.current;
		if (!uploads || !id) return;
		void uploads.pick(`${id}:src`, file, (src, shape) =>
			write(id, "src", src, shape),
		);
	};

	const slots =
		selected?.type === "Photos" ? photoSlots(selected as BlockNode) : null;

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
					<ul className="grid gap-2">
						{slots.map((slot) => {
							const name = `Photo ${slot.number}`;
							const action = slot.src ? "Change" : "Add";
							return (
								<li
									key={slot.id}
									className="flex h-10 items-center gap-3 text-sm"
								>
									<span className="w-16 shrink-0 font-medium">{name}</span>
									{slot.src ? (
										<img
											src={slot.src}
											alt=""
											className="size-10 rounded-md border border-(--line-soft) object-cover"
										/>
									) : (
										<span className="text-muted-foreground">Empty</span>
									)}
									<Button
										variant="outline"
										size="xs"
										className="ml-auto"
										aria-label={`${action} ${name}`}
										onClick={() => {
											if (!slot.src && uploads) {
												target.current = slot.id;
												fileInput.current?.click();
											}
											actions.show(slot.id);
										}}
									>
										{action}
									</Button>
								</li>
							);
						})}
					</ul>
				</section>
			)}
		</>
	);
}
