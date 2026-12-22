import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import type { ColumnDef } from "@tanstack/react-table";
import type { TableRecord } from "../table.types";

/** A grid column for a table column; `canWriteDefault` when the engine writes DEFAULT from the grid. */
export const toColumnDef = (
	col: ColumnInfoSchemaType,
	canWriteDefault = false,
): ColumnDef<TableRecord> => ({
	// Not accessorKey: a dot in a column's name is not a path.
	id: col.columnName,
	accessorFn: (row) => row[col.columnName],
	header: col.columnName,
	meta: { column: col, hasDefault: canWriteDefault && col.columnDefault !== null },
	size: (col.columnName.length + (col.dataTypeLabel?.length || 0)) * 5 + 100,
	minSize: 100,
	maxSize: 500,
});
