import { useRowVirtualizer } from "@db-studio/ui/data-grid";
import type { Table } from "@tanstack/react-table";
import type { Virtualizer } from "@tanstack/react-virtual";
import { type RefObject, useState } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import type { TableRef } from "@/utils/table-id";
import { TableBodyRow } from "./table-body-row";
import { TableRowMenu } from "./table-row-menu";

interface TableBodyProps extends TableRef {
	columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>;
	table: Table<TableRecord>;
	tableContainerRef: RefObject<HTMLDivElement | null>;
	virtualPaddingLeft: number | undefined;
	virtualPaddingRight: number | undefined;
}

export const TableBody = ({
	columnVirtualizer,
	table,
	tableName,
	schemaName,
	tableContainerRef,
	virtualPaddingLeft,
	virtualPaddingRight,
}: TableBodyProps) => {
	const { rows } = table.getRowModel();

	const rowVirtualizer = useRowVirtualizer(rows.length, tableContainerRef);

	const virtualRows = rowVirtualizer.getVirtualItems();
	const virtualColumns = columnVirtualizer.getVirtualItems();
	const { columnSizing } = table.getState();
	const [menuRowIndex, setMenuRowIndex] = useState<number>();

	return (
		<TableRowMenu
			tableName={tableName}
			schemaName={schemaName}
			row={menuRowIndex === undefined ? undefined : rows[menuRowIndex]?.original}
			onOpenChange={(open) => {
				if (!open) setMenuRowIndex(undefined);
			}}
		>
			<tbody
				onContextMenu={(event) => {
					const index = (event.target as HTMLElement).closest("tr")?.dataset.index;
					setMenuRowIndex(index === undefined ? undefined : Number(index));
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
