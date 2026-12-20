import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { getCoreRowModel, type TableMeta, useReactTable } from "@tanstack/react-table";
import { TableCell } from "@/features/tables/components/table-cell";
import type { ActiveCellEditor, EditScope, TableRecord } from "@/features/tables/table.types";
import { toColumnDef } from "@/features/tables/utils/column-def";

/** The table every `GridCell` edits. */
export const editScope: EditScope = { id: "users", keyColumns: ["id"] };

/**
 * The grid's cell for `column` in `row`, built from the grid's column definition and focused,
 * with its editor open unless `isEditing` is false. An open editor puts its save in `activeEditor`,
 * as the grid's Save button and Cmd/Ctrl+S call it.
 */
export const GridCell = ({
	column,
	row,
	isEditing = true,
	onCellEditingStop,
	activeEditor,
}: {
	column: ColumnInfoSchemaType;
	row: TableRecord;
	isEditing?: boolean;
	onCellEditingStop?: TableMeta<TableRecord>["onCellEditingStop"];
	activeEditor?: ActiveCellEditor;
}) => {
	const position = { rowIndex: 0, columnId: column.columnName };

	const table = useReactTable({
		data: [row],
		columns: [toColumnDef(column)],
		getCoreRowModel: getCoreRowModel(),
		meta: {
			editScope,
			focusedCell: position,
			editingCell: isEditing ? position : null,
			onCellEditingStop,
			activeEditor,
		},
	});

	const [cell] = table.getRowModel().rows[0].getVisibleCells();

	return (
		<TableCell
			cell={cell}
			table={table}
		/>
	);
};
