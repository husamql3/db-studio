import type { CreateTableSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { posthogAnalytics } from "@/lib/posthog";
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
	const { selectedDatabase, dbType } = useDatabaseStore();

	const { mutateAsync: createTableMutation, isPending: isCreatingTable } = useMutation<
		string,
		ApiError,
		CreateTableSchemaType
	>({
		mutationFn: async (data) => {
			const res = await createTableRequest(data, selectedDatabase);

			return res.data.data;
		},
		onSuccess: async (_message, { tableName }) => {
			await queryClient.invalidateQueries({ queryKey: tableKeys.lists() });
			void navigate({ to: "/table/$table", params: { table: tableName } });

			if (dbType) posthogAnalytics.capture("table_created", { db_type: dbType });
		},
	});

	const createTable = async (data: CreateTableSchemaType) =>
		toast
			.promise(createTableMutation(data), {
				loading: "Creating table...",
				success: (message) => message || "Table created successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to create table"),
			})
			.unwrap();

	return {
		createTable,
		isCreatingTable,
	};
};
