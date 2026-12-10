import { type ChatActiveViewSchemaType, filterSchema } from "@db-studio/shared/types";
import { useParams, useSearch } from "@tanstack/react-router";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";

/**
 * The table open in the current route, for the assistant's context. Filters contribute their
 * column names only: their values are row data, which the schema setting never shares.
 */
export const useActiveView = (): ChatActiveViewSchemaType => {
	const params = useParams({ strict: false });
	const activeSchema = useTableSchemaName();
	const search = useSearch({ strict: false });

	if (!("table" in params) || !params.table) return {};

	const filters = filterSchema.array().safeParse("filters" in search && search.filters);

	const filterColumns = filters.success
		? [...new Set(filters.data.map((filter) => filter.columnName))]
		: [];

	return {
		activeTable: params.table,
		...(activeSchema && { activeSchema }),
		...(filterColumns.length > 0 && { activeFilterColumns: filterColumns }),
	};
};
