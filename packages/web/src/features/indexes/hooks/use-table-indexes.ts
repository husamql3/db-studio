import { useQuery } from "@tanstack/react-query";
import { getTableIndexes } from "@/shared/api";
import { indexKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useTableIndexes = ({ tableName, schemaName }: TableRef) => {
	const { selectedDatabase } = useDatabaseStore();

	const {
		data: tableIndexes,
		isLoading: isLoadingTableIndexes,
		isRefetching: isRefetchingTableIndexes,
		error: errorTableIndexes,
		refetch: refetchTableIndexes,
	} = useQuery({
		queryKey: indexKeys.table(tableName, selectedDatabase, schemaName),
		queryFn: () => getTableIndexes(tableName, selectedDatabase, schemaName),
		select: (res) => res.data.data,
		enabled: !!tableName && !!selectedDatabase,
	});

	return {
		tableIndexes,
		isLoadingTableIndexes,
		isRefetchingTableIndexes,
		errorTableIndexes,
		refetchTableIndexes,
	};
};
