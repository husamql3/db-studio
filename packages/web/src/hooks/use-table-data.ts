import type {
	FilterType,
	SortDirection,
	SortType,
	TableDataResultSchemaType,
} from "@db-studio/shared/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getTableData } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const DEFAULT_PAGE_LIMIT = "50";

export type TablePageParams = TableRef & {
	cursor: string | null;
	direction: string | null;
	limit: string | null;
	/** In priority order; none keeps the table's own order. */
	sorts: SortType[];
	filters: FilterType[];
};

/** A page the server lists from a cursor it returned: "asc" reads on from it, "desc" back. */
export type PageCursor = { cursor: string; direction: SortDirection };

/** The pages after and before the one `meta` describes; null at either end. */
export const adjacentPages = (meta: TableDataResultSchemaType["meta"] | undefined) => ({
	next: meta?.nextCursor ? { cursor: meta.nextCursor, direction: "asc" as const } : null,
	prev: meta?.prevCursor ? { cursor: meta.prevCursor, direction: "desc" as const } : null,
});

export const useTableData = (params: TablePageParams) => {
	const { selectedDatabase } = useDatabaseStore();

	const { sorts, filters, ...rest } = params;

	const page = {
		...rest,
		sort: sorts.length > 0 ? JSON.stringify(sorts) : undefined,
		filters: filters.length > 0 ? JSON.stringify(filters) : undefined,
		db: selectedDatabase,
	};

	const fetchPage = (target: typeof page) =>
		getTableData({
			tableName: target.tableName,
			schemaName: target.schemaName,
			limit: target.limit || DEFAULT_PAGE_LIMIT,
			db: target.db ?? undefined,
			cursor: target.cursor,
			direction: target.direction,
			sort: target.sort,
			filters: target.filters,
		});

	const {
		data: tableData,
		isLoading: isLoadingTableData,
		isRefetching: isRefetchingTableData,
		refetch: refetchTableData,
		error: errorTableData,
	} = useQuery({
		queryKey: tableKeys.data(page),
		queryFn: () => fetchPage(page),
		select: (res) => res.data.data,
		enabled: !!page.tableName,
	});

	const queryClient = useQueryClient();

	/**
	 * Loads a neighbouring page into the cache, e.g. while the pointer is on its button, so the
	 * page shows without waiting on the database once it is clicked.
	 */
	const prefetchPage = (neighbour: PageCursor) => {
		const target = { ...page, ...neighbour };
		void queryClient.prefetchQuery({
			queryKey: tableKeys.data(target),
			queryFn: () => fetchPage(target),
		});
	};

	return {
		tableData,
		prefetchPage,
		/** Changes whenever the grid shows a different page, sort or filter. */
		pageKey: JSON.stringify(tableKeys.data(page)),
		isLoadingTableData,
		isRefetchingTableData,
		errorTableData,
		refetchTableData,
	};
};
