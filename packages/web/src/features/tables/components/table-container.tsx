import type { Table } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import type { TableRecord } from "@/features/tables/table.type";
import { useGridClipboard } from "../hooks/use-grid-clipboard";
import { PastePreviewDialog } from "./paste-preview-dialog";
import { TableBody } from "./table-body";
import { TableHead } from "./table-head";

const ROW_HEIGHT = 33;

/** The sticky header row's height, `h-9`. */
const HEADER_HEIGHT = 36;

export const TableContainer = ({
	table,
	tableName,
	pageKey,
	children,
}: {
	table: Table<TableRecord>;
	tableName: string;
	pageKey: string;
	/** Shown under the header row, e.g. the empty state of a page with no rows. */
	children?: ReactNode;
}) => {
	const visibleColumns = table.getVisibleLeafColumns();

	// The virtualizers need to know the scrollable container element
	const tableContainerRef = useRef<HTMLDivElement | null>(null);
	const { onCopy, onPaste, preview, stagePreview, closePreview } = useGridClipboard(table);

	// Another page, sort or filter starts at the top, even when it was cached and the grid stayed
	// mounted; Live mode refreshing the same page keeps the position.
	useLayoutEffect(() => {
		tableContainerRef.current?.scrollTo({ top: 0 });
	}, [pageKey]);

	// we are using a slightly different virtualization strategy for columns (compared to virtual rows) in order to support dynamic row heights
	const columnVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableCellElement>({
		count: visibleColumns.length,
		estimateSize: (index) => visibleColumns[index].getSize(), //estimate width of each column for accurate scrollbar dragging
		getScrollElement: () => tableContainerRef.current,
		horizontal: true,
		overscan: 3, // how many columns to render on each side off screen each way (adjust this for performance)
	});

	const { rows } = table.getRowModel();

	// Every row is one h-8 line plus a 1px border, so rows are never measured: measuring each
	// mounted row forced a synchronous layout per row on every render and scroll.
	const rowVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
		count: rows.length,
		estimateSize: () => ROW_HEIGHT,
		getScrollElement: () => tableContainerRef.current,
		overscan: 5,
		// Rows scrolled in from below clear the sticky header's offset.
		scrollPaddingEnd: HEADER_HEIGHT,
	});

	const meta = table.options.meta;

	// Mounts a cell that may lie outside the rendered rows and columns; the cell takes DOM focus
	// once it mounts.
	const scrollToCell = (cell: { rowIndex: number; columnId: string }) => {
		rowVirtualizer.scrollToIndex(cell.rowIndex, { align: "auto" });
		const columnIndex = visibleColumns.findIndex((column) => column.id === cell.columnId);

		if (columnIndex >= 0) columnVirtualizer.scrollToIndex(columnIndex, { align: "auto" });
	};

	useEffect(() => {
		if (meta?.focusedCell) scrollToCell(meta.focusedCell);
	}, [meta?.focusedCell]);

	// An arrow key with focus on the page, e.g. after the focused cell scrolled away, returns to
	// the grid's focused cell, or its first cell.
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (!event.key.startsWith("Arrow") || event.defaultPrevented) return;
			const active = document.activeElement;

			if (active && active !== document.body && active !== tableContainerRef.current) return;
			const cell = table.options.meta?.tabStopCell;

			if (!cell) return;

			event.preventDefault();
			table.options.meta?.onCellClick?.(cell.rowIndex, cell.columnId);
			// A mounted cell that is already the focused one gets no new focus from its own effect.
			tableContainerRef.current?.querySelector<HTMLElement>("[data-focused]")?.focus();
		};

		document.addEventListener("keydown", onKeyDown);

		return () => document.removeEventListener("keydown", onKeyDown);
	}, [table]);

	const virtualColumns = columnVirtualizer.getVirtualItems();

	//different virtualization strategy for columns - instead of absolute and translateY, we add empty columns to the left and right
	let virtualPaddingLeft: number | undefined;
	let virtualPaddingRight: number | undefined;

	if (columnVirtualizer && virtualColumns?.length) {
		virtualPaddingLeft = virtualColumns[0]?.start ?? 0;
		virtualPaddingRight =
			columnVirtualizer.getTotalSize() - (virtualColumns[virtualColumns.length - 1]?.end ?? 0);
	}

	return (
		<div
			className="w-full flex-1 overflow-auto bg-background text-foreground"
			ref={tableContainerRef}
			style={{
				position: "relative",
			}}
			onCopy={onCopy}
			onPaste={onPaste}
		>
			{/* Even though we're still using sematic table tags, we must use CSS grid and flexbox for dynamic row heights */}
			<table
				style={{ display: "grid" }}
				className="text-foreground"
			>
				<TableHead
					columnVirtualizer={columnVirtualizer}
					table={table}
					virtualPaddingLeft={virtualPaddingLeft}
					virtualPaddingRight={virtualPaddingRight}
					tableName={tableName}
				/>
				<TableBody
					columnVirtualizer={columnVirtualizer}
					rowVirtualizer={rowVirtualizer}
					table={table}
					tableName={tableName}
					virtualPaddingLeft={virtualPaddingLeft as number | undefined}
					virtualPaddingRight={virtualPaddingRight}
				/>
			</table>
			{children}
			<PastePreviewDialog
				preview={preview}
				onStage={stagePreview}
				onClose={closePreview}
			/>
		</div>
	);
};
