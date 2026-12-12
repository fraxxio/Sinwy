import { createContext } from "react";

/** The line an upload left under a photo's Shape; it shows while the photo still has this `src` and `aspect`. */
export type ShapeNotice = { src: unknown; aspect: unknown; line: string };

/** The editor session's upload notices by block id; they are never saved. */
export function createShapeNotices() {
	const notices = new Map<string, ShapeNotice>();
	const listeners = new Set<() => void>();
	const changed = () => {
		for (const listener of listeners) listener();
	};
	return {
		get: (blockId: string) => notices.get(blockId),
		set(blockId: string, notice: ShapeNotice) {
			notices.set(blockId, notice);
			changed();
		},
		clear(blockIds: readonly string[]) {
			if (blockIds.map((id) => notices.delete(id)).includes(true)) changed();
		},
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export type ShapeNotices = ReturnType<typeof createShapeNotices>;

export const ShapeNoticesContext = createContext<ShapeNotices | null>(null);
