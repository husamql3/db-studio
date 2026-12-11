import { useMutation, useQueryClient } from "@tanstack/react-query";
import { posthogAnalytics } from "@/lib/posthog";
import { executeQuery } from "@/shared/api";
import { isOpenConnectionQuery } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

export const useExecuteQuery = () => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	return useMutation({
		mutationFn: async (query: string) =>
			(await executeQuery({ query, db: selectedDatabase })).data.data,
		// A query can change anything the connection holds, its databases included. Not awaited:
		// the result shows while the other screens refetch.
		onSuccess: () => {
			void queryClient.invalidateQueries({ predicate: isOpenConnectionQuery });

			posthogAnalytics.capture("query_executed");
		},
	});
};
