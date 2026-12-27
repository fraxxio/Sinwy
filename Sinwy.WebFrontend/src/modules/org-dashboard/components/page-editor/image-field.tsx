import { type ComponentData, useGetPuck } from "@puckeditor/core";
import { BLOCKS, type Blocks } from "@sinwy/shared";
import { ImageIcon, LoaderCircleIcon } from "lucide-react";
import {
	createContext,
	type DragEvent,
	use,
	useCallback,
	useId,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import type { CustomFieldUi } from "#/shared/components/page-builder/puck-config";
import { Button } from "#/shared/components/ui/button";
import { Input } from "#/shared/components/ui/input";
import { cn } from "#/shared/lib/utils";
import { EditorField, usePuck } from "./editor-fields";
import {
	CROP_FRAME_MIN,
	cropOf,
	type ImageShape,
	matchNotice,
	uploadNotice,
	uploadShape,
} from "./images";
import { photosRowOf } from "./photo-row";
import { PhotoSizesContext, usePhotoSize } from "./photo-sizes";
import { ShapeNoticesContext } from "./shape-notices";
import { isBusy, type Uploads } from "./uploads";

export const EditorUploadsContext = createContext<Uploads | null>(null);

const isUploadedImage = (src: string) => src.includes("/api/files/pages/");

const noUploads = () => () => {};

/**
 * Writes the uploaded photo, and the shape that fits it where the block has one, as a single history entry. The first
 * photo in a Photos row sets the shape of every slot; a later one takes the shape of the photos already there, which
 * stay as they are. The photo's Shape says what the upload set.
 */
export function useWriteImage() {
	const getPuck = useGetPuck();
	const notices = use(ShapeNoticesContext);
	return (blockId: string, name: string, src: string, shape: ImageShape) => {
		const puck = getPuck();
		const at = puck.getSelectorForId(blockId);
		const item = at && puck.getItemBySelector(at);
		if (!at || !item) return false;
		const note = (aspect: ImageShape, line: string) =>
			notices?.set(blockId, { src, aspect, line });
		const row = photosRowOf(puck, blockId);
		if (row) {
			const { aspect, isFirst, isMixed } = uploadShape(
				shape,
				row.photos.map((p) => p.props),
				blockId,
			);
			if (isFirst) {
				notices?.clear(row.photos.map((p) => p.props.id));
				if (row.photos.some((p) => p.props["aspect"] !== aspect))
					note(aspect, uploadNotice(shape, aspect, true));
			} else {
				notices?.clear([blockId]);
				if (item.props["aspect"] !== aspect || shape !== aspect)
					note(aspect, matchNotice(aspect, isMixed));
			}
			row.replace(
				row.photos.map((p) => {
					const isUploaded = p.props.id === blockId;
					return isUploaded || isFirst
						? {
								...p,
								props: {
									...p.props,
									...(isUploaded && { [name]: src }),
									aspect,
								},
							}
						: p;
				}),
				isFirst ? aspect : undefined,
			);
			return true;
		}
		const hasShape = "aspect" in ((BLOCKS as Blocks)[item.type]?.fields ?? {});
		notices?.clear([blockId]);
		if (hasShape && item.props["aspect"] !== shape)
			note(shape, uploadNotice(shape, shape, false));
		const data: ComponentData = {
			...item,
			props: {
				...item.props,
				[name]: src,
				...(hasShape && { aspect: shape }),
			},
		};
		puck.dispatch({
			type: "replace",
			destinationZone: at.zone,
			destinationIndex: at.index,
			data,
		});
		return true;
	};
}

/**
 * The whole photo, sized to its own proportions once loaded, with the part its Shape crops on the page dimmed. Not
 * while uploading: the preview is then the new photo but the Shape still the old one's.
 */
function PhotoPreview({
	src,
	aspect,
	busy,
}: {
	src: string;
	aspect: unknown;
	busy: boolean;
}) {
	const sizes = use(PhotoSizesContext);
	const size = usePhotoSize(src);
	const crop = size && !busy ? cropOf(size.width, size.height, aspect) : null;
	const edge = crop && crop.fraction >= CROP_FRAME_MIN ? crop.fraction / 2 : 0;
	return (
		<div
			className="relative w-full overflow-hidden"
			style={
				size && {
					aspectRatio: `${size.width} / ${size.height}`,
					width: `min(100%, ${(12 * size.width) / size.height}rem)`,
				}
			}
		>
			<img
				src={src}
				alt=""
				className={cn(
					"max-h-48 w-full object-contain",
					size && "h-full",
					busy && "opacity-60",
				)}
				onLoad={({ currentTarget: { naturalWidth, naturalHeight } }) => {
					if (naturalWidth > 0 && naturalHeight > 0)
						sizes?.set(src, { width: naturalWidth, height: naturalHeight });
				}}
			/>
			{crop && edge > 0 && (
				<div
					aria-hidden
					data-crop={crop.hides}
					className="absolute border border-white/80 shadow-[0_0_0_100vmax_rgb(0_0_0/0.55)]"
					style={
						crop.hides === "sides"
							? { inset: `0 ${edge * 100}%` }
							: { inset: `${edge * 100}% 0` }
					}
				/>
			)}
		</div>
	);
}

function ImageField({
	label,
	name,
	value,
	onChange,
	readOnly,
}: {
	label: string;
	name: string;
	value: string;
	onChange: (value: string) => void;
	readOnly?: boolean | undefined;
}) {
	const uploads = use(EditorUploadsContext);
	const blockId = usePuck(
		(s) => s.selectedItem?.props.id as string | undefined,
	);
	const aspect = usePuck((s) => s.selectedItem?.props["aspect"]);
	const key = blockId ? `${blockId}:${name}` : null;
	const write = useWriteImage();
	const inputId = useId();
	const fileInput = useRef<HTMLInputElement>(null);
	const [addressOpen, setAddressOpen] = useState(
		() => value !== "" && !isUploadedImage(value),
	);
	const [dragging, setDragging] = useState(false);

	const shown = useSyncExternalStore(
		uploads?.subscribe ?? noUploads,
		useCallback(
			() => (uploads && key ? uploads.view(key) : null),
			[uploads, key],
		),
	);
	const busy = isBusy(shown);

	const pick = (file: File) => {
		if (!uploads || !blockId || !key) return;
		void uploads.pick(key, file, (src, shape) =>
			write(blockId, name, src, shape),
		);
	};

	const change = (next: string) => {
		if (uploads && key) uploads.dismiss(key);
		onChange(next);
	};

	const onDrop = (event: DragEvent) => {
		event.preventDefault();
		setDragging(false);
		const file = event.dataTransfer.files[0];
		if (file && !readOnly && !busy) pick(file);
	};

	const image = (shown && "preview" in shown && shown.preview) || value;

	return (
		<EditorField label={label} readOnly={readOnly}>
			<section
				aria-label={`${label} preview`}
				className={cn(
					"relative grid min-h-28 place-items-center overflow-hidden rounded-lg border border-(--line-soft) bg-muted/60",
					!image && "border-2 border-dashed",
					dragging && "border-primary bg-primary/5",
				)}
				onDragOver={(event) => {
					event.preventDefault();
					setDragging(true);
				}}
				onDragLeave={() => setDragging(false)}
				onDrop={onDrop}
			>
				{image ? (
					<PhotoPreview src={image} aspect={aspect} busy={busy} />
				) : (
					!busy && (
						<div className="grid justify-items-center gap-1 p-4 text-center text-muted-foreground text-xs">
							<ImageIcon className="size-5" />
							Drop a photo here
						</div>
					)
				)}
				{busy && (
					<div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-background/85 px-2 py-1 text-xs">
						<LoaderCircleIcon className="size-3.5 animate-spin" />
						{shown?.status === "preparing" ? "Preparing photo…" : "Uploading…"}
					</div>
				)}
			</section>
			<input
				ref={fileInput}
				type="file"
				accept="image/*"
				aria-label={`Upload ${label.toLowerCase()}`}
				className="hidden"
				onChange={(event) => {
					const file = event.currentTarget.files?.[0];
					event.currentTarget.value = "";
					if (file) pick(file);
				}}
			/>
			{shown?.status === "failed" && (
				<div role="alert" className="grid gap-1.5 text-destructive text-xs">
					{shown.message}
					{shown.retry && (
						<Button
							type="button"
							variant="outline"
							size="xs"
							className="justify-self-start"
							onClick={shown.retry}
						>
							Retry
						</Button>
					)}
				</div>
			)}
			{!readOnly && (
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={busy || !uploads}
						onClick={() => fileInput.current?.click()}
					>
						{value ? "Change photo" : "Upload photo"}
					</Button>
					{value && (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={busy}
							onClick={() => change("")}
						>
							Remove
						</Button>
					)}
				</div>
			)}
			{addressOpen ? (
				<div className="grid gap-1.5">
					<label htmlFor={inputId} className="text-muted-foreground text-xs">
						Web address of the photo
					</label>
					<Input
						id={inputId}
						value={value}
						placeholder="https://"
						readOnly={readOnly}
						onChange={(event) => change(event.currentTarget.value)}
					/>
				</div>
			) : (
				!readOnly && (
					<Button
						type="button"
						variant="link"
						size="xs"
						className="justify-self-start px-0 text-muted-foreground"
						onClick={() => setAddressOpen(true)}
					>
						Use a web address instead
					</Button>
				)
			)}
		</EditorField>
	);
}

export const imageField: CustomFieldUi = {
	type: "custom",
	render: ({ field, name, value, onChange, readOnly }) => (
		<ImageField
			label={field.label ?? name}
			name={name}
			value={typeof value === "string" ? value : ""}
			onChange={onChange}
			readOnly={readOnly}
		/>
	),
};
