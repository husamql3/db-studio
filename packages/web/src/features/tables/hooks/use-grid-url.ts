import {
	type FilterType,
	filterSchema,
	type SortDirection,
	sortDirections,
} from "@db-studio/shared/types";
import { parseAsJson, parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { z } from "zod";
import type { PageCursor, TablePageParams } from "@/hooks/use-table-data";
import { GRID_FILTERS_KEY } from "@/lib/sections";
import type { TableRef } from "@/utils/table-id";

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

const urlKeys = { direction: "dir", filters: GRID_FILTERS_KEY };

const FIRST_PAGE = { cursor: null, direction: null };

/**
 * The main grid's page, sort, page size and filters, kept in the URL. Anything that changes
 * which rows are listed starts again from the first page.
 */
export const useGridUrl = () => {
	const [state, setState] = useQueryStates(gridUrlParsers, { urlKeys });
	const { sort, order } = state;

	return {
		...state,
		/** The one sort the server applies: ascending unless the link names an order. */
		sorts: sort ? [{ columnName: sort, direction: order ?? "asc" }] : [],
		/** Null leaves the rows in the table's order. */
		setSort: (sort: { column: string; order: SortDirection } | null) =>
			setState({ ...FIRST_PAGE, sort: sort?.column ?? null, order: sort?.order ?? null }),
		setLimit: (limit: number) => setState({ ...FIRST_PAGE, limit: String(limit) }),
		/** Null is the first page. */
		goToPage: (page: PageCursor | null) => setState(page ?? FIRST_PAGE),
		applyFilters: (filters: FilterType[]) => setState({ ...FIRST_PAGE, filters }),
	};
};

/** The page of the table the main grid shows. */
export const useGridPage = ({ tableName, schemaName }: TableRef): TablePageParams => {
	const { cursor, direction, limit, sorts, filters } = useGridUrl();

	return { tableName, schemaName, cursor, direction, limit, sorts, filters };
};
