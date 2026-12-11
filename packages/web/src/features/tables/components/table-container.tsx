import { useColumnVirtualizer } from "@db-studio/ui/data-grid";
import type { Table } from "@tanstack/react-table";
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
