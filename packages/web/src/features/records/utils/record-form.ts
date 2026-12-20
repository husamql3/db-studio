import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { cellText, parseCellText, readCellValue } from "@/utils/cell-codec";

/** A record form's fields by column name, each holding the text its input edits. */
export type RecordFormValues = Record<string, string>;

/**
 * A record as the grid's text; NULL shows as an empty field. A JSON value shows as JSON, so a
 * JSON string keeps its quotes and reads back as the same string.
 */
export const toFormValues = (
	row: Record<string, unknown> | undefined,
	tableCols: ColumnInfoSchemaType[] | undefined,
): RecordFormValues =>
	Object.fromEntries(
		(tableCols ?? []).map((col) => {
			const value = readCellValue(row?.[col.columnName], col);
			const isJson = col.dataType === "json" || col.dataType === "array";

			return [
				col.columnName,
				isJson && value !== null && value !== undefined
					? JSON.stringify(value)
					: cellText(value),
			];
		}),
	);

/**
 * The values the form's fields write, each read by its column's codec, or why a field holds no
 * value of its column. A field never touched has no value and is left out, so the database
 * fills it.
 */
export const readFormValues = (
	values: Partial<RecordFormValues>,
	tableCols: ColumnInfoSchemaType[],
): { values: Record<string, unknown> } | { errors: Record<string, string> } => {
	const read: Record<string, unknown> = {};
	const errors: Record<string, string> = {};

	for (const col of tableCols) {
		const text = values[col.columnName];

		if (text === undefined) continue;
		const result = parseCellText(text, col);

		if ("error" in result) errors[col.columnName] = result.error;
		else read[col.columnName] = result.value;
	}

	return Object.keys(errors).length > 0 ? { errors } : { values: read };
};
