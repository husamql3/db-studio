import type { Row, Table } from "@tanstack/react-table";
import type { Virtualizer } from "@tanstack/react-virtual";
import { useState } from "react";
import type { TableRecord } from "@/features/tables/table.type";
import { TableBodyRow } from "./table-body-row";
import { TableRowMenu } from "./table-row-menu";

interface TableBodyProps {
	columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>;
	rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>;
	table: Table<TableRecord>;
	tableName: string;
	virtualPaddingLeft: number | undefined;
	virtualPaddingRight: number | undefined;
}

export const TableBody = ({
	columnVirtualizer,
	rowVirtualizer,
	table,
	tableName,
	virtualPaddingLeft,
	virtualPaddingRight,
}: TableBodyProps) => {
	const { rows } = table.getRowModel();

	const virtualRows = rowVirtualizer.getVirtualItems();
	const virtualColumns = columnVirtualizer.getVirtualItems();
	// The row and data column under the pointer when the menu opened.
	const [menuCell, setMenuCell] = useState<{ rowIndex: number; columnId?: string }>();
	const menuRowIndex = menuCell?.rowIndex;

	return (
		<TableRowMenu
			tableName={tableName}
			row={menuRowIndex === undefined ? undefined : rows[menuRowIndex]?.original}
			columnId={menuCell?.columnId}
			onOpenChange={(open) => {
				if (!open) setMenuCell(undefined);
			}}
		>
			<tbody
				onContextMenu={(event) => {
					const target = event.target as HTMLElement;
					const index = target.closest("tr")?.dataset.index;
					const columnId = target.closest<HTMLElement>("td")?.dataset.columnId;
					setMenuCell(index === undefined ? undefined : { rowIndex: Number(index), columnId });
				}}
				style={{
					display: "grid",
					height: `${rowVirtualizer.getTotalSize()}px`, //tells scrollbar how big the table is
					position: "relative", //needed for absolute positioning of rows
				}}
			>
				{virtualRows.map((virtualRow) => {
					const row = rows[virtualRow.index] as Row<TableRecord>;

					return (
						<TableBodyRow
							key={row.id}
							row={row}
							tableState={table.getState()}
							tableMeta={table.options.meta}
							virtualColumns={virtualColumns}
							virtualPaddingLeft={virtualPaddingLeft}
							virtualPaddingRight={virtualPaddingRight}
							virtualRow={virtualRow}
							isMenuOpen={virtualRow.index === menuRowIndex}
						/>
					);
				})}
			</tbody>
		</TableRowMenu>
	);
};
