import {
	type FilterType,
	filterSchema,
	type SortDirection,
	sortDirections,
} from "@db-studio/shared/types";
import { parseAsJson, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { z } from "zod";
import type { TablePageParams } from "@/hooks/use-table-data";
import { CONSTANTS } from "@/utils/constants";

const KEYS = CONSTANTS.TABLE_STATE_KEYS;
const filterList = z.array(filterSchema);

// Links are hand-edited and outlive schema changes: filters that are no filter list read as none.
const gridUrlParsers = {
	cursor: parseAsString,
	direction: parseAsStringLiteral(sortDirections),
	limit: parseAsString,
	sort: parseAsString,
	order: parseAsStringLiteral(sortDirections),
	filters: parseAsJson((value) => filterList.safeParse(value).data ?? null)
		.withDefault([])
		.withOptions({ history: "push" }),
};

const urlKeys = {
	cursor: KEYS.CURSOR,
	direction: KEYS.DIRECTION,
	limit: KEYS.LIMIT,
	sort: KEYS.SORT,
	order: KEYS.ORDER,
	filters: KEYS.FILTERS,
};

const FIRST_PAGE = { cursor: null, direction: null };

/**
 * The main grid's page, sort, page size and filters, kept in the URL. Anything that changes
 * which rows are listed starts again from the first page.
 */
export const useGridUrl = () => {
	const [state, setState] = useQueryStates(gridUrlParsers, { urlKeys });

	return {
		...state,
		/** Null leaves the rows in the table's order. */
		setSort: (sort: { column: string; order: SortDirection } | null) =>
			setState({ ...FIRST_PAGE, sort: sort?.column ?? null, order: sort?.order ?? null }),
		setLimit: (limit: number) => setState({ ...FIRST_PAGE, limit: String(limit) }),
		/** The page after `cursor` ("asc") or before it ("desc"); no cursor is the first page. */
		goToPage: (cursor: string | null, direction: SortDirection | null) =>
			setState({ cursor, direction }),
		applyFilters: (filters: FilterType[]) => setState({ ...FIRST_PAGE, filters }),
	};
};

/** The page of `tableName` the main grid shows. */
export const useGridPage = (
	tableName: string,
	schemaName: string | undefined,
): TablePageParams => {
	const { cursor, direction, limit, sort, order, filters } = useGridUrl();

	return { tableName, schemaName, cursor, direction, limit, sort, order, filters };
};

/** Search params that open a table's grid showing only the rows `filters` match. */
export const filteredGridSearch = (filters: FilterType[], schemaName: string | undefined) => ({
	[KEYS.FILTERS]: filters,
	[CONSTANTS.TABLE_SCHEMA]: schemaName,
});
