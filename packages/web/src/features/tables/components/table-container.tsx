import type { Table } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useLayoutEffect, useRef } from "react";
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
}: TableRef & {
	table: Table<TableRecord>;
	pageKey: string;
}) => {
	const visibleColumns = table.getVisibleLeafColumns();

	const tableContainerRef = useRef<HTMLDivElement | null>(null);
	const { onCopy, onPaste, preview, stagePreview, closePreview } = useGridClipboard(table);

	// Another page, sort or filter starts at the top, even when it was cached and the grid stayed
	// mounted; Live mode refreshing the same page keeps the position.
	useLayoutEffect(() => {
		tableContainerRef.current?.scrollTo({ top: 0 });
	}, [pageKey]);

	const columnVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableCellElement>({
		count: visibleColumns.length,
		estimateSize: (index) => visibleColumns[index].getSize(),
		getScrollElement: () => tableContainerRef.current,
		horizontal: true,
		overscan: 3,
	});

	const virtualColumns = columnVirtualizer.getVirtualItems();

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
				/>
				<TableBody
					columnVirtualizer={columnVirtualizer}
					table={table}
					tableName={tableName}
					schemaName={schemaName}
					tableContainerRef={tableContainerRef}
					virtualPaddingLeft={virtualPaddingLeft}
					virtualPaddingRight={virtualPaddingRight}
				/>
			</table>
			<PastePreviewDialog
				preview={preview}
				onStage={stagePreview}
				onClose={closePreview}
			/>
		</div>
	);
};
