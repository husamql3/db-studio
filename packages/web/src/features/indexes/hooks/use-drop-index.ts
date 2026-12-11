import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dropIndex as dropIndexRequest, type ApiError, apiErrorMessage } from "@/shared/api";
import { indexKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

export const useDropIndex = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName: string | undefined;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: dropIndexMutation, isPending: isDroppingIndex } = useMutation({
		mutationFn: async (indexName: string) => {
			const res = await dropIndexRequest({
				tableName,
				schemaName,
				indexName,
				db: selectedDatabase,
			});

			return res.data.data;
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({
				queryKey: indexKeys.byTable(tableName),
				exact: false,
			});
		},
	});

	const dropIndex = (indexName: string) =>
		toast
			.promise(dropIndexMutation(indexName), {
				loading: "Dropping index...",
				success: (message) => message || "Index dropped successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to drop index"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		dropIndex,
		isDroppingIndex,
	};
};
