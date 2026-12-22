import type { Table } from "@tanstack/react-table";
import { type ReactNode, useRef } from "react";
import { DataGridBody } from "./data-grid-body";
import { DataGridHead } from "./data-grid-head";
import { useColumnVirtualizer } from "./use-grid-virtualizers";

export const DataGridContainer = <TRow,>({
	table,
	renderCellAccessory,
}: {
	table: Table<TRow>;
	renderCellAccessory?: (value: unknown) => ReactNode;
}) => {
	const tableContainerRef = useRef<HTMLDivElement | null>(null);

	const { columnVirtualizer, virtualPaddingLeft, virtualPaddingRight } = useColumnVirtualizer(
		table,
		tableContainerRef,
	);

	return (
		<div
			className="w-full flex-1 overflow-auto"
			ref={tableContainerRef}
			style={{ position: "relative" }}
		>
			<table style={{ display: "grid" }}>
				<DataGridHead
					columnVirtualizer={columnVirtualizer}
					table={table}
					virtualPaddingLeft={virtualPaddingLeft}
					virtualPaddingRight={virtualPaddingRight}
				/>
				<DataGridBody
					columnVirtualizer={columnVirtualizer}
					renderCellAccessory={renderCellAccessory}
					table={table}
					tableContainerRef={tableContainerRef}
					virtualPaddingLeft={virtualPaddingLeft}
					virtualPaddingRight={virtualPaddingRight}
				/>
			</table>
		</div>
	);
};
