import { ActionBar, type Overrides } from "@puckeditor/core";
import type { BlockNode } from "@sinwy/shared";
import {
	ArrowDownIcon,
	ArrowLeftIcon,
	ArrowRightIcon,
	ArrowUpIcon,
	CopyPlusIcon,
	CornerLeftUpIcon,
	EllipsisIcon,
	Trash2Icon,
} from "lucide-react";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Button } from "#/shared/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "#/shared/components/ui/dropdown-menu";
import { cn } from "#/shared/lib/utils";
import {
	blockTitle,
	breadcrumb,
	canvasLabel,
	moveLabels,
	ROOT_ZONE,
} from "./block-actions";
import { usePuck } from "./editor-config";
import { useBlockActions } from "./use-block-actions";

let canvasZoom = 1;
const zoomListeners = new Set<() => void>();

/**
 * How far the canvas scales the page down, so the chrome inside it can scale back up and stay readable. Puck renders
 * that chrome outside the preview's React tree, where a context from the canvas doesn't reach.
 */
export const setCanvasZoom = (zoom: number) => {
	if (zoom === canvasZoom) return;
	canvasZoom = zoom;
	for (const listener of zoomListeners) listener();
};

const subscribeToZoom = (listener: () => void) => {
	zoomListeners.add(listener);
	return () => zoomListeners.delete(listener);
};

const useCanvasZoom = () =>
	useSyncExternalStore(subscribeToZoom, () => canvasZoom);

/** A move button's scoped label can be longer than half the panel, so it wraps rather than spill. */
const WRAPS = "h-auto min-h-8 whitespace-normal py-1";

export function BlockToolbar() {
	const actions = useBlockActions();
	const label = usePuck((s) =>
		s.selectedItem
			? (s.config.components[s.selectedItem.type]?.label ?? s.selectedItem.type)
			: null,
	);
	const title = usePuck((s) =>
		s.selectedItem ? blockTitle(s.selectedItem as BlockNode) : null,
	);
	const first = usePuck((s) => s.appState.ui.itemSelector?.index === 0);
	const last = usePuck((s) => {
		const selector = s.appState.ui.itemSelector;
		return (
			!selector?.zone ||
			!s.getItemBySelector({ zone: selector.zone, index: selector.index + 1 })
		);
	});
	const hasParent = usePuck((s) => {
		const zone = s.appState.ui.itemSelector?.zone;
		return !!zone && zone !== ROOT_ZONE;
	});
	const panelLabel = usePuck((s) => {
		if (!s.selectedItem) return null;
		const typeLabel =
			s.config.components[s.selectedItem.type]?.label ?? s.selectedItem.type;
		const content = s.appState.data.content as BlockNode[];
		const id = s.selectedItem.props.id as string;
		const crumb = breadcrumb(content, id);
		if (
			crumb?.parent != null &&
			crumb.own !== typeLabel &&
			!crumb.own.includes("·")
		)
			return crumb.own;
		return typeLabel;
	});
	const content = usePuck((s) => s.appState.data.content);
	const selector = usePuck((s) => s.appState.ui.itemSelector);
	const width = usePuck((s) => s.appState.ui.viewports.current.width);
	if (label === null) return null;

	const move = moveLabels(
		content as BlockNode[],
		{ zone: selector?.zone ?? ROOT_ZONE, index: selector?.index ?? 0 },
		typeof width === "number" ? width : Number.POSITIVE_INFINITY,
	);
	const horizontal = move.axis === "horizontal";
	const BackIcon = horizontal ? ArrowLeftIcon : ArrowUpIcon;
	const ForwardIcon = horizontal ? ArrowRightIcon : ArrowDownIcon;

	return (
		<div className="grid gap-3 border-(--line-soft) border-b p-4">
			<div className="flex items-center justify-between gap-2">
				<div className="min-w-0">
					<h2 className="truncate font-heading font-semibold text-sm">
						{panelLabel}
					</h2>
					{title && (
						<p className="truncate text-muted-foreground text-xs">{title}</p>
					)}
				</div>
				{hasParent && (
					<Button variant="ghost" size="xs" onClick={actions.selectParent}>
						<CornerLeftUpIcon aria-hidden />
						Select parent block
					</Button>
				)}
			</div>
			<div className="grid grid-cols-2 gap-1.5">
				<Button
					variant="outline"
					size="sm"
					className={WRAPS}
					disabled={first}
					onClick={() => actions.move(-1)}
				>
					<BackIcon aria-hidden />
					{move.back}
				</Button>
				<Button
					variant="outline"
					size="sm"
					className={WRAPS}
					disabled={last}
					onClick={() => actions.move(1)}
				>
					<ForwardIcon aria-hidden />
					{move.forward}
				</Button>
				<Button variant="outline" size="sm" onClick={actions.duplicate}>
					<CopyPlusIcon aria-hidden />
					Duplicate
				</Button>
				<Button variant="destructive" size="sm" onClick={actions.remove}>
					<Trash2Icon aria-hidden />
					Delete
				</Button>
			</div>
		</div>
	);
}

/** Space between the bar and the selected block's edges, in screen pixels. */
const BAR_INSET = 8;
/** The bar's widest, in screen pixels. */
const BAR_MAX_WIDTH = 384;

/**
 * The id of the block whose overlay holds the bar if that block is selected, null if it isn't, and undefined while
 * Puck draws no `BlockOverlay`, as during a drag by the handle.
 */
const selectionOf = (bar: HTMLElement) => {
	const overlay = bar
		.closest("[data-puck-overlay]")
		?.querySelector("[data-block-overlay]");
	return overlay ? overlay.getAttribute("data-selected-block") : undefined;
};

const blockElement = (bar: HTMLElement, id: string) =>
	bar.ownerDocument.querySelector(`[data-puck-component="${CSS.escape(id)}"]`);

/**
 * Moves the bar from Puck's spot above the selected block into the block's top-right corner, kept in view while the
 * block scrolls. In a narrow block the action labels collapse to icons (`data-compact`), then the crumbs truncate; a
 * block too small even for that keeps the compact bar just above, but never above the canvas's top edge.
 * Puck draws a bar for every hovered block too; `selected` tells which one to fill.
 */
function useCornerPlacement(zoom: number, forceAbove: boolean) {
	const ref = useRef<HTMLDivElement>(null);
	const shift = useRef({ x: 0, y: 0 });
	const [blockId, setBlockId] = useState<string | null>(null);

	const place = useCallback(() => {
		const bar = ref.current;
		const block = bar && blockId && blockElement(bar, blockId);
		if (!bar || !block) return;
		const box = block.getBoundingClientRect();
		const inset = BAR_INSET / zoom;
		const room = Math.min(BAR_MAX_WIDTH, (box.width - inset) * zoom);
		bar.removeAttribute("data-compact");
		bar.style.maxWidth = "none";
		bar.toggleAttribute("data-compact", bar.offsetWidth > room);
		bar.style.maxWidth = `${room}px`;
		const fits =
			bar.scrollWidth <= bar.clientWidth &&
			bar.offsetHeight / zoom <= box.height / 2;
		if (!fits) {
			bar.setAttribute("data-compact", "");
			bar.style.maxWidth = `${BAR_MAX_WIDTH}px`;
		}
		const placed = bar.getBoundingClientRect();
		const height = bar.offsetHeight / zoom;
		const prevBottom =
			block.previousElementSibling?.getBoundingClientRect().bottom ?? 0;
		// in a side-by-side row the previous photo is beside this one, not above it
		const floor = prevBottom <= box.top ? prevBottom : 0;
		const top =
			fits && !forceAbove
				? Math.max(
						box.top,
						Math.min(Math.max(box.top, 0) + inset, box.bottom - inset - height),
					)
				: Math.min(
						Math.max(box.top - inset - height, floor, 0),
						box.bottom - height,
					);
		const x = box.right - inset - (placed.right - shift.current.x);
		const y = top - (placed.top - shift.current.y);
		shift.current = { x, y };
		bar.style.transform = `translate(${x}px, ${y}px) scale(${1 / zoom})`;
	}, [blockId, zoom, forceAbove]);

	useLayoutEffect(() => {
		const selection = ref.current && selectionOf(ref.current);
		if (selection !== undefined) setBlockId(selection);
		place();
	});

	useEffect(() => {
		const bar = ref.current;
		const block = bar && blockId && blockElement(bar, blockId);
		if (!bar || !block) return;
		const doc = bar.ownerDocument;
		const observer = new ResizeObserver(place);
		observer.observe(bar);
		observer.observe(block);
		doc.addEventListener("scroll", place, { capture: true, passive: true });
		return () => {
			observer.disconnect();
			doc.removeEventListener("scroll", place, { capture: true });
		};
	}, [blockId, place]);

	return { ref, selected: blockId !== null };
}

/** The canvas's name for a block, from its own Heading or the titled block around it. */
const useCanvasLabel = (id: string | undefined) =>
	usePuck((s) =>
		id ? canvasLabel(s.appState.data.content as BlockNode[], id) : null,
	);

function BlockActionBar({
	label,
	dragHandle,
}: {
	label?: string | undefined;
	dragHandle?: ReactNode;
}) {
	const actions = useBlockActions();
	const content = usePuck((s) => s.appState.data.content as BlockNode[]);
	const selectedId = usePuck(
		(s) => s.selectedItem?.props.id as string | undefined,
	);
	const crumb = selectedId ? breadcrumb(content, selectedId) : null;
	const own = crumb?.own ?? label;
	const isPhotos = usePuck((s) => s.selectedItem?.type === "Photos");
	const zoom = useCanvasZoom();
	const { ref, selected } = useCornerPlacement(zoom, isPhotos);
	const duplicateLabel = crumb?.isPhotoSlot ? "Duplicate photo" : "Duplicate";
	const deleteLabel = crumb?.isPhotoSlot ? "Delete photo" : "Delete";
	return (
		<div
			ref={ref}
			data-block-bar={selected || undefined}
			className="group absolute top-0 right-0 flex w-max origin-top-right *:min-w-0"
		>
			{selected && (
				<ActionBar>
					{dragHandle && <ActionBar.Group>{dragHandle}</ActionBar.Group>}
					<div
						data-block-crumbs
						className="flex min-w-0 items-center whitespace-nowrap px-1 font-medium text-xs [&>button]:min-w-12"
					>
						{crumb?.parent && (
							<>
								<ActionBar.Action
									label={`Select the whole ${crumb.parent} block`}
									aria-label={`Select the whole ${crumb.parent} block`}
									onClick={actions.selectParent}
								>
									<span className="truncate">{crumb.parent}</span>
								</ActionBar.Action>
								<span aria-hidden className="shrink-0 opacity-60">
									{" › "}
								</span>
							</>
						)}
						{own && (
							<span className="max-w-48 shrink-0 truncate px-1.5">{own}</span>
						)}
					</div>
					<ActionBar.Group>
						<DropdownMenu>
							<DropdownMenuTrigger
								render={
									<Button
										variant="ghost"
										size="icon-sm"
										aria-label="Block actions"
									/>
								}
							>
								<EllipsisIcon aria-hidden className="size-4" />
							</DropdownMenuTrigger>
							<DropdownMenuContent align="end">
								<DropdownMenuItem onClick={actions.duplicate}>
									<CopyPlusIcon aria-hidden />
									{duplicateLabel}
								</DropdownMenuItem>
								<DropdownMenuSeparator />
								<DropdownMenuItem
									variant="destructive"
									onClick={actions.remove}
								>
									<Trash2Icon aria-hidden />
									{deleteLabel}
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</ActionBar.Group>
				</ActionBar>
			)}
		</div>
	);
}

function BlockOverlay({
	hover,
	isSelected,
	componentId,
	componentType,
}: {
	hover: boolean;
	isSelected: boolean;
	componentId: string;
	componentType: string;
}) {
	const zoom = useCanvasZoom();
	const label = useCanvasLabel(componentId) ?? componentType;
	return (
		<div
			data-block-overlay
			data-selected-block={isSelected ? componentId : undefined}
			className={cn(
				"pointer-events-none absolute inset-0 rounded-sm",
				isSelected
					? "ring-2 ring-sky-600 ring-inset"
					: hover && "bg-sky-500/5 ring-2 ring-sky-400 ring-inset",
			)}
		>
			{hover && !isSelected && (
				<span
					className="absolute top-0 left-0 max-w-64 origin-top-left truncate rounded-br bg-sky-600 px-1.5 py-0.5 font-medium text-[11px] text-white"
					style={{ transform: `scale(${1 / zoom})` }}
				>
					{label}
				</span>
			)}
		</div>
	);
}

export const chromeOverrides: Partial<Overrides> = {
	actionBar: ({ label, dragHandle }) => (
		<BlockActionBar label={label} dragHandle={dragHandle} />
	),
	componentOverlay: ({ hover, isSelected, componentId, componentType }) => (
		<BlockOverlay
			hover={hover}
			isSelected={isSelected}
			componentId={componentId}
			componentType={componentType}
		/>
	),
};
