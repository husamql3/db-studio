import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import type { TableRecord } from "@/features/tables/table.type";
import { toWriteValues } from "@/utils/cell-variant";

// Column defaults that mean the database fills the value itself
// (serial sequences, identities, auto-increment, generated UUIDs).
const GENERATED_DEFAULT_PATTERNS = [
	"nextval(",
	"next_value",
	"auto_increment",
	"autoincrement",
	"identity",
	"uuid_generate",
	"gen_random_uuid",
	"newid(",
	"newsequentialid(",
];

export const isGeneratedColumn = (
	column: Pick<ColumnInfoSchemaType, "columnDefault">,
): boolean => {
	const columnDefault = column.columnDefault?.toLowerCase() ?? "";

	return GENERATED_DEFAULT_PATTERNS.some((pattern) => columnDefault.includes(pattern));
};

export const toFormValues = (
	row: TableRecord | undefined,
	tableCols: ColumnInfoSchemaType[] | undefined,
): Record<string, string> => {
	const values: Record<string, string> = {};

	if (!row || !tableCols) return values;

	for (const col of tableCols) {
		const value = row[col.columnName];

		if (value === null || value === undefined) {
			values[col.columnName] = "";
		} else if (typeof value === "boolean") {
			values[col.columnName] = value ? "true" : "false";
		} else if (typeof value === "object") {
			try {
				values[col.columnName] = JSON.stringify(value);
			} catch {
				values[col.columnName] = String(value);
			}
		} else {
			values[col.columnName] = String(value);
		}
	}

	return values;
};

export const buildRowUpdates = (
	dirtyFields: Partial<Record<string, boolean>>,
	values: Record<string, string>,
	tableCols: ColumnInfoSchemaType[],
): Array<{ columnName: string; value: unknown }> => {
	const written = toWriteValues(values, tableCols);

	return Object.keys(dirtyFields)
		.filter((columnName) => dirtyFields[columnName])
		.map((columnName) => ({
			columnName,
			value: written[columnName] === undefined ? "" : written[columnName],
		}));
};

// Separate seam so tests can mock clipboard access without patching globals.
export const copyTextToClipboard = async (value: string): Promise<void> => {
	await navigator.clipboard.writeText(value);
};
