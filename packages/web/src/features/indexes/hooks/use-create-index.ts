import type { CreateIndexSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	createIndex as createIndexRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { indexKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

export const useCreateIndex = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName: string | undefined;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: createIndexMutation, isPending: isCreatingIndex } = useMutation({
		mutationFn: async (data: CreateIndexSchemaType) => {
			const res = await createIndexRequest({
				tableName,
				schemaName,
				data,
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

	const createIndex = (data: CreateIndexSchemaType) =>
		toast
			.promise(createIndexMutation(data), {
				loading: "Creating index...",
				success: (message) => message || "Index created successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to create index"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		createIndex,
		isCreatingIndex,
	};
};
