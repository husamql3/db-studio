import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { posthogAnalytics } from "@/lib/posthog";
import { type ApiError, executeQuery } from "@/shared/api";
import { isOpenConnectionQuery } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

/** Runs a query on the selected database; its variables are the query text. */
export const useExecuteQuery = () => {
	const queryClient = useQueryClient();
	const { selectedDatabase, dbType } = useDatabaseStore();

	return useMutation<ExecuteQueryResult, ApiError, string>({
		mutationFn: async (query) =>
			(await executeQuery({ query, db: selectedDatabase })).data.data,
		// A query can change anything the connection holds, its databases included. Not awaited:
		// the result shows while the other screens refetch.
		onSuccess: () => {
			void queryClient.invalidateQueries({ predicate: isOpenConnectionQuery });

			if (dbType) posthogAnalytics.capture("query_executed", { db_type: dbType });
		},
	});
};
