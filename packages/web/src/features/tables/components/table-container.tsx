import { useColumnVirtualizer, useRowVirtualizer } from "@db-studio/ui/data-grid";
import type { Table } from "@tanstack/react-table";
import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import type { TableRef } from "@/utils/table-id";
import { useGridClipboard } from "../hooks/use-grid-clipboard";
import { PastePreviewDialog } from "./paste-preview-dialog";
import { TableBody } from "./table-body";
import { TableHead } from "./table-head";

export const TableContainer = ({
	table,
	tableName,
	schemaName,
	pageKey,
	children,
}: TableRef & {
	table: Table<TableRecord>;
	pageKey: string;
	/** Shown under the header row, e.g. the empty state of a page with no rows. */
	children?: ReactNode;
}) => {
	const tableContainerRef = useRef<HTMLDivElement | null>(null);
	const { onCopy, onPaste, preview, stagePreview, closePreview } = useGridClipboard(table);

	// Another page, sort or filter starts at the top, even when it was cached and the grid stayed
	// mounted; Live mode refreshing the same page keeps the position.
	useLayoutEffect(() => {
		tableContainerRef.current?.scrollTo({ top: 0 });
	}, [pageKey]);

	const { columnVirtualizer, virtualPaddingLeft, virtualPaddingRight } = useColumnVirtualizer(
		table,
		tableContainerRef,
	);

	const rowVirtualizer = useRowVirtualizer(table.getRowModel().rows.length, tableContainerRef);
	const meta = table.options.meta;

	// Mounts a cell that may lie outside the rendered rows and columns; the cell takes DOM focus
	// once it mounts.
	const scrollToCell = (cell: { rowIndex: number; columnId: string }) => {
		rowVirtualizer.scrollToIndex(cell.rowIndex, { align: "auto" });

		const columnIndex = table
			.getVisibleLeafColumns()
			.findIndex((column) => column.id === cell.columnId);

		if (columnIndex >= 0) columnVirtualizer.scrollToIndex(columnIndex, { align: "auto" });
	};

	useEffect(() => {
		if (meta?.focusedCell) scrollToCell(meta.focusedCell);
	}, [meta?.focusedCell]);

	// An arrow key with focus on the page, e.g. after the focused cell scrolled away, returns to
	// the grid's focused cell, or its first cell.
	useEffect(() => {
		const onKeyDown = (event: Event) => {
			// Browser autofill sends a keydown that is a plain Event, with no key.
			if (!(event instanceof KeyboardEvent)) return;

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
			<table
				style={{ display: "grid" }}
				className="text-foreground"
			>
				<TableHead
					columnVirtualizer={columnVirtualizer}
					table={table}
					virtualPaddingLeft={virtualPaddingLeft}
					virtualPaddingRight={virtualPaddingRight}
				/>
				<TableBody
					columnVirtualizer={columnVirtualizer}
					rowVirtualizer={rowVirtualizer}
					table={table}
					tableName={tableName}
					schemaName={schemaName}
					virtualPaddingLeft={virtualPaddingLeft}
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
