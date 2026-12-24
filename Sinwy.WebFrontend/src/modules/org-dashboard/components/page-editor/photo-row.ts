import type { ComponentData, PuckApi } from "@puckeditor/core";

/** The Photos row a block sits in, if any; `replace` rewrites the row's photos as one history entry. */
export function photosRowOf(
	{ dispatch, getItemBySelector, getSelectorForId }: PuckApi,
	blockId: string,
) {
	const at = getSelectorForId(blockId);
	if (!at) return null;
	const [parentId = "", slot = ""] = at.zone.split(":");
	const rowAt = getSelectorForId(parentId);
	const row = rowAt && getItemBySelector(rowAt);
	if (!rowAt || row?.type !== "Photos") return null;
	return {
		photos: row.props[slot] as ComponentData[],
		replace: (photos: ComponentData[], rowShape?: "auto" | "square" | "wide") =>
			dispatch({
				type: "replace",
				destinationZone: rowAt.zone,
				destinationIndex: rowAt.index,
				data: {
					...row,
					props: {
						...row.props,
						[slot]: photos,
						...(rowShape !== undefined && { rowShape }),
					},
				},
			}),
	};
}
