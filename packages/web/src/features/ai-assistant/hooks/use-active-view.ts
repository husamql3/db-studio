import { type ChatActiveViewSchemaType, filterSchema } from "@db-studio/shared/types";
import { useSearch } from "@tanstack/react-router";
import { useOpenTable } from "@/lib/sections";

/**
 * The table open in the current route, for the assistant's context. Filters contribute their
 * column names only: their values are row data, which the schema setting never shares.
 */
export const useActiveView = (): ChatActiveViewSchemaType => {
	const openTable = useOpenTable();
	const search = useSearch({ strict: false });

	if (!openTable?.tableName) return {};

	const filters = filterSchema.array().safeParse("filters" in search && search.filters);

	const filterColumns = filters.success
		? [...new Set(filters.data.map((filter) => filter.columnName))]
		: [];

	return {
		activeTable: openTable.tableName,
		...(openTable.schemaName && { activeSchema: openTable.schemaName }),
		...(filterColumns.length > 0 && { activeFilterColumns: filterColumns }),
	};
};
