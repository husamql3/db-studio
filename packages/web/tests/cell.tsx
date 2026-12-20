import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { getCoreRowModel, type TableMeta, useReactTable } from "@tanstack/react-table";
import { useState } from "react";
import { TableCell } from "@/features/tables/components/table-cell";
import type {
	ActiveCellEditor,
	EditingCell,
	EditScope,
	TableRecord,
} from "@/features/tables/table.types";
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
	initialText,
	onCellEditingStart,
	onCellEditingStop,
	activeEditor,
}: {
	column: ColumnInfoSchemaType;
	row: TableRecord;
	isEditing?: boolean;
	initialText?: string;
	onCellEditingStart?: TableMeta<TableRecord>["onCellEditingStart"];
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
			editingCell: isEditing ? { ...position, initialText } : null,
			onCellEditingStart,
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

/** A focused, closed cell that opens its editor the way the grid does: on a key or Enter. */
export const FocusedGridCell = ({
	column,
	row,
}: {
	column: ColumnInfoSchemaType;
	row: TableRecord;
}) => {
	const [editing, setEditing] = useState<EditingCell | null>(null);

	return (
		<GridCell
			column={column}
			row={row}
			isEditing={editing !== null}
			initialText={editing?.initialText}
			onCellEditingStart={(rowIndex, columnId, initialText) =>
				setEditing({ rowIndex, columnId, initialText })
			}
			onCellEditingStop={() => setEditing(null)}
		/>
	);
};
