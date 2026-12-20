import { useQuery } from "@tanstack/react-query";
import { getTableColumns } from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useTableCols = ({ tableName, schemaName }: TableRef) => {
	const { selectedDatabase } = useDatabaseStore();

	const {
		data: tableCols,
		isLoading: isLoadingTableCols,
		isRefetching: isRefetchingTableCols,
		error: errorTableCols,
		refetch: refetchTableCols,
	} = useQuery({
		queryKey: tableKeys.columns(tableName, selectedDatabase, schemaName),
		queryFn: () => getTableColumns(tableName, selectedDatabase, schemaName),
		select: (res) => res.data.data,
		enabled: !!tableName && !!selectedDatabase,
	});

	return {
		tableCols,
		isLoadingTableCols,
		isRefetchingTableCols,
		errorTableCols,
		refetchTableCols,
	};
};
