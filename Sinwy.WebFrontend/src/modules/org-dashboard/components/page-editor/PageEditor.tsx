import {
	type Data,
	type Overrides,
	Puck,
	type UiState,
} from "@puckeditor/core";
import { type ReactNode, useState } from "react";
import type { PageMetadata } from "#/shared/components/page-builder/blocks";
import type { Autosave } from "./autosave";
import { chromeOverrides } from "./BlockChrome";
import { BlockAccessProvider } from "./BlockDrawer";
import { reportDelete } from "./DeleteToast";
import { canvasOverrides } from "./EditorCanvas";
import { EditorLayout } from "./EditorLayout";
import { DESKTOP_WIDTH, editorConfig, VIEWPORTS } from "./editor-config";
import {
	EditorPagesContext,
	EditorServicesContext,
	fieldOverrides,
} from "./editor-fields";
import { EditorUploadsContext } from "./image-field";
import type { NamedPage } from "./links";
import type { Publishing } from "./PublishControls";
import { createPhotoSizes, PhotoSizesContext } from "./photo-sizes";
import type { ConflictActions } from "./SaveControls";
import type { PageData } from "./save";
import { createShapeNotices, ShapeNoticesContext } from "./shape-notices";
import type { Uploads } from "./uploads";

/** Puck's canvas picks the starting viewport and ours isn't Puck's, so the editor opens on desktop here. */
const INITIAL_UI: Partial<UiState> = {
	viewports: {
		current: { width: DESKTOP_WIDTH, height: "auto" },
		controlsVisible: true,
		options: VIEWPORTS,
	},
};

const OVERRIDES: Partial<Overrides> = {
	...fieldOverrides,
	...chromeOverrides,
	...canvasOverrides,
};

/** With the handle on, a selected Text block's body press goes to its inline editor and the handle moves it. */
// A mouse press starts a drag only once the pointer moves: patches/@puckeditor%2Fcore@0.24.0.patch
const DND = { enableDragHandle: true };

export function PageEditor({
	data,
	metadata,
	otherPages,
	title,
	path,
	back,
	autosave,
	uploads,
	conflict,
	publishing,
}: {
	data: PageData;
	metadata: PageMetadata;
	/** The org's live pages other than this one, which a Button can open. */
	otherPages: readonly NamedPage[];
	title: string;
	path: string;
	back: ReactNode;
	autosave: Autosave;
	uploads: Uploads;
	conflict: ConflictActions;
	publishing: Publishing;
}) {
	const [shapeNotices] = useState(createShapeNotices);
	const [photoSizes] = useState(createPhotoSizes);
	return (
		<EditorServicesContext value={metadata.services}>
			<EditorPagesContext value={otherPages}>
				<EditorUploadsContext value={uploads}>
					<ShapeNoticesContext value={shapeNotices}>
						<PhotoSizesContext value={photoSizes}>
							<BlockAccessProvider>
								<Puck
									config={editorConfig}
									data={data as Data}
									metadata={metadata}
									ui={INITIAL_UI}
									viewports={VIEWPORTS}
									overrides={OVERRIDES}
									dnd={DND}
									height="100%"
									onAction={reportDelete}
								>
									<EditorLayout
										title={title}
										path={path}
										back={back}
										autosave={autosave}
										uploads={uploads}
										conflict={conflict}
										publishing={publishing}
									/>
								</Puck>
							</BlockAccessProvider>
						</PhotoSizesContext>
					</ShapeNoticesContext>
				</EditorUploadsContext>
			</EditorPagesContext>
		</EditorServicesContext>
	);
}
