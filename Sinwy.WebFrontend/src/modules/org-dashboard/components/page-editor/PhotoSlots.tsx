import type { BlockNode } from "@sinwy/shared";
import { Button } from "#/shared/components/ui/button";
import { usePuck } from "./editor-config";
import { photoSlots } from "./images";
import { useBlockActions } from "./use-block-actions";

/** With a Photos block selected: how to fill its photos, and a row per photo that selects it. */
export function PhotoSlots() {
	const selected = usePuck((s) => s.selectedItem);
	const actions = useBlockActions();
	if (selected?.type !== "Photos") return null;
	const slots = photoSlots(selected as BlockNode);

	return (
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
						<li key={slot.id} className="flex h-10 items-center gap-3 text-sm">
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
								onClick={() => actions.show(slot.id)}
							>
								{action}
							</Button>
						</li>
					);
				})}
			</ul>
		</section>
	);
}
