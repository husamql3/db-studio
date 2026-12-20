import type { CreateTableSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { posthogAnalytics } from "@/lib/posthog";
import { tableLink } from "@/lib/sections";
import {
	createTable as createTableRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";

export const useCreateTable = () => {
	const queryClient = useQueryClient();
	const navigate = useNavigate();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: createTableMutation, isPending: isCreatingTable } = useMutation({
		mutationFn: async (data: CreateTableSchemaType) => {
			const res = await createTableRequest(data, selectedDatabase);

			return res.data.data;
		},
		onSuccess: async (_message, { tableName }) => {
			await queryClient.invalidateQueries({ queryKey: tableKeys.lists() });
			// The table lands in the connection's default schema, which the form does not name.
			void navigate(tableLink({ tableName, schemaName: undefined }));

			posthogAnalytics.capture("table_created");
		},
	});

	const createTable = (data: CreateTableSchemaType) =>
		toast
			.promise(createTableMutation(data), {
				loading: "Creating table...",
				success: (message) => message || "Table created successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to create table"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		createTable,
		isCreatingTable,
	};
};
