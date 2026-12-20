import type { SchemaGraphTable } from "@/shared/api";

export type SchemaCompletion = { label: string; kind: "table" | "column"; detail: string };

/** Columns of `tables`, one per name, each with the type or tables it belongs to. */
const columnsOf = (tables: SchemaGraphTable[]): SchemaCompletion[] => {
	const columns = new Map<string, SchemaCompletion>();

	for (const table of tables) {
		for (const column of table.columns) {
			const seen = columns.get(column.columnName);

			columns.set(column.columnName, {
				label: column.columnName,
				kind: "column",
				detail: seen
					? `${seen.detail}, ${table.tableName}`
					: tables.length === 1
						? column.dataTypeLabel
						: table.tableName,
			});
		}
	}

	return [...columns.values()];
};

/**
 * The tables and columns to suggest at the end of `textBeforeCursor`. After `name.` only what
 * `name` holds: a table's columns, a schema's tables, or every column when `name` is neither
 * (an alias). Elsewhere every table, schema-qualified when there are several schemas, and
 * every column.
 */
export const schemaCompletions = (tables: SchemaGraphTable[], textBeforeCursor: string) => {
	const qualifier = textBeforeCursor.match(/([\w$]+)\.[\w$]*$/)?.[1]?.toLowerCase();

	if (qualifier !== undefined) {
		const named = tables.filter((table) => table.tableName.toLowerCase() === qualifier);
		const inSchema = tables.filter((table) => table.schemaName?.toLowerCase() === qualifier);

		const items =
			named.length === 0 && inSchema.length > 0
				? inSchema.map((table): SchemaCompletion => ({
						label: table.tableName,
						kind: "table",
						detail: table.schemaName ?? "",
					}))
				: columnsOf(named.length > 0 ? named : tables);

		return { afterDot: true, items };
	}

	const multiSchema = new Set(tables.map((table) => table.schemaName)).size > 1;

	return {
		afterDot: false,
		items: [
			...tables.map((table): SchemaCompletion => ({
				label:
					multiSchema && table.schemaName
						? `${table.schemaName}.${table.tableName}`
						: table.tableName,
				kind: "table",
				detail: `${table.columns.length} columns`,
			})),
			...columnsOf(tables),
		],
	};
};
