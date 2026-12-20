import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { stableStringify } from "@/utils/stable-stringify";
import type { TableRecord } from "../table.types";

/**
 * The columns that tell a table's rows apart: its primary key, all of a composite one, else an
 * `id` column, which the web app picks and sends as the key; none when the table has neither.
 */
export const rowKeyColumns = (tableCols: ColumnInfoSchemaType[]): string[] => {
	const primaryKey = tableCols.flatMap((col) => (col.isPrimaryKey ? [col.columnName] : []));

	if (primaryKey.length > 0) return primaryKey;

	return tableCols.some((col) => col.columnName === "id") ? ["id"] : [];
};

/**
 * A row's identity as text: the grid's row id, and the key of its drafts and live diffs. Keeps
 * each value's type, so a MongoDB `_id` of 1 and one of "1" stay two rows. Without key columns a
 * row is known by its content.
 */
export const rowKey = (row: TableRecord, keyColumns: string[]) =>
	stableStringify(keyColumns.length > 0 ? keyColumns.map((column) => row[column]) : row);
