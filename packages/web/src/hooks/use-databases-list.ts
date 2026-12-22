import { queryOptions, useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { getCurrentDatabase, getDatabases } from "@/shared/api";
import { databaseKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

const databasesListQuery = queryOptions({
	queryKey: databaseKeys.list(),
	queryFn: getDatabases,
	select: (response) => response.data.data.databases,
	staleTime: 1000 * 60 * 5,
});

export const useDatabasesList = () => {
	const { data, isLoading, refetch, isRefetching } = useQuery(databasesListQuery);

	return {
		databases: data,
		isLoadingDatabases: isLoading,
		refetchDatabases: refetch,
		isRefetchingDatabases: isRefetching,
	};
};

/**
 * Selects the server's current database, else the first listed. Initialized once one is selected
 * (or there is none), so the app's first requests already name it.
 */
export const useInitializeDatabase = () => {
	const { selectedDatabase, setSelectedDatabase } = useDatabaseStore();

	const {
		data: databases,
		isLoading: isLoadingDatabases,
		error: databasesError,
		refetch: refetchDatabases,
	} = useQuery(databasesListQuery);

	const {
		data: currentDatabase,
		isLoading: isLoadingCurrentDatabase,
		error: currentDatabaseError,
		refetch: refetchCurrentDatabase,
	} = useQuery({
		queryKey: databaseKeys.current(),
		queryFn: async () => (await getCurrentDatabase()).data.data.db,
		staleTime: 1000 * 60 * 5,
	});

	const isLoading = isLoadingDatabases || isLoadingCurrentDatabase;
	const databaseToSelect = currentDatabase || databases?.[0]?.name;

	useEffect(() => {
		if (!isLoading && !selectedDatabase && databaseToSelect) {
			setSelectedDatabase(databaseToSelect);
		}
	}, [isLoading, selectedDatabase, databaseToSelect, setSelectedDatabase]);

	return {
		isInitialized: !isLoading && (selectedDatabase !== null || !databaseToSelect),
		error: databasesError || currentDatabaseError,
		retry: () => {
			void refetchDatabases();
			void refetchCurrentDatabase();
		},
	};
};
