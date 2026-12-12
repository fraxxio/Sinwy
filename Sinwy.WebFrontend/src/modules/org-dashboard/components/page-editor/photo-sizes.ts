import { createContext, use, useSyncExternalStore } from "react";

export type PhotoSize = { width: number; height: number };

/** The natural size of each photo the settings preview has loaded this session, by the `src` it loaded. */
export function createPhotoSizes() {
	const sizes = new Map<string, PhotoSize>();
	const listeners = new Set<() => void>();
	return {
		get: (src: string) => sizes.get(src),
		set(src: string, size: PhotoSize) {
			const known = sizes.get(src);
			if (known?.width === size.width && known.height === size.height) return;
			sizes.set(src, size);
			for (const listener of listeners) listener();
		},
		subscribe(listener: () => void) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export type PhotoSizes = ReturnType<typeof createPhotoSizes>;

export const PhotoSizesContext = createContext<PhotoSizes | null>(null);

const noSizes = () => () => {};

export function usePhotoSize(src: unknown) {
	const sizes = use(PhotoSizesContext);
	return useSyncExternalStore(sizes?.subscribe ?? noSizes, () =>
		sizes && typeof src === "string" ? sizes.get(src) : undefined,
	);
}
