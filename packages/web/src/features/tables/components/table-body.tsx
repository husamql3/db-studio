import type { Table } from "@tanstack/react-table";
import type { Virtualizer } from "@tanstack/react-virtual";
import { useState } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import type { TableRef } from "@/utils/table-id";
import { TableBodyRow } from "./table-body-row";
import { TableRowMenu } from "./table-row-menu";

interface TableBodyProps extends TableRef {
	columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>;
	rowVirtualizer: Virtualizer<HTMLDivElement, HTMLTableRowElement>;
	table: Table<TableRecord>;
	virtualPaddingLeft: number | undefined;
	virtualPaddingRight: number | undefined;
}

export const TableBody = ({
	columnVirtualizer,
	rowVirtualizer,
	table,
	tableName,
	schemaName,
	virtualPaddingLeft,
	virtualPaddingRight,
}: TableBodyProps) => {
	const { rows } = table.getRowModel();

	const virtualRows = rowVirtualizer.getVirtualItems();
	const virtualColumns = columnVirtualizer.getVirtualItems();
	const { columnSizing } = table.getState();
	// The row and data column under the pointer when the menu opened.
	const [menuCell, setMenuCell] = useState<{ rowIndex: number; columnId?: string }>();
	const menuRowIndex = menuCell?.rowIndex;

	return (
		<TableRowMenu
			tableName={tableName}
			schemaName={schemaName}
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
					height: `${rowVirtualizer.getTotalSize()}px`,
					position: "relative",
				}}
			>
				{virtualRows.map((virtualRow) => {
					const row = rows[virtualRow.index];

					return (
						<TableBodyRow
							key={row.id}
							row={row}
							cells={row.getVisibleCells()}
							isSelected={row.getIsSelected()}
							columnSizing={columnSizing}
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
