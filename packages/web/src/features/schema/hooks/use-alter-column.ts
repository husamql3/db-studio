import type { AlterColumnSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	alterColumn as alterColumnRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { invalidateTable } from "@/shared/query/invalidate-table";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useAlterColumn = ({
	tableName,
	schemaName,
	columnName,
}: TableRef & {
	columnName: string;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: alterColumnMutation, isPending: isAlteringColumn } = useMutation({
		mutationFn: async (data: AlterColumnSchemaType) => {
			const res = await alterColumnRequest({
				tableName,
				schemaName,
				columnName,
				data,
				db: selectedDatabase,
			});

			return res.data.data;
		},
		onSuccess: async () => {
			await invalidateTable(queryClient, tableName);
		},
	});

	const alterColumn = (data: AlterColumnSchemaType) =>
		toast
			.promise(alterColumnMutation(data), {
				loading: "Updating column...",
				success: (message) => message || "Column updated successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to update column"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		alterColumn,
		isAlteringColumn,
	};
};
