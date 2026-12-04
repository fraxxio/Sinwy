import { storageClient } from "@backend/infrastructure/storage";
import { pageImageSizeName } from "@sinwy/shared";

/** Keys for a new upload: one folder holding the original, named by its width, and its sizes. */
export const newPageImageKeys = (
	organizationId: string,
	width: number,
	extension: string,
) => {
	const folder = `pages/${organizationId}/${crypto.randomUUID()}/`;
	return {
		folder,
		key: `${folder}${width}.${extension}`,
		sizeKey: (size: number) => `${folder}${pageImageSizeName(size)}`,
	};
};

const UPLOAD_KEY = /^(pages\/[\w-]+\/[\w-]+\/)\d+\.(?:jpg|png|webp)$/;

/** Deletes a tracked image's files: its upload's folder, or the file alone for an upload stored before sizes. */
export const deletePageImageFiles = (key: string) => {
	const folder = UPLOAD_KEY.exec(key)?.[1];
	return folder
		? storageClient.deletePrefix(folder)
		: storageClient.delete(key);
};
