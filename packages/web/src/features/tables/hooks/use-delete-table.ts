import type { DeleteTableResult } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	deleteTable as deleteTableRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { forgetTable } from "@/shared/query/invalidate-table";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useDeleteTable = () => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: deleteTableAsync, isPending: isDeletingTable } = useMutation({
		mutationFn: async ({
			tableName,
			schemaName,
			cascade,
		}: TableRef & { cascade: boolean }): Promise<DeleteTableResult> => {
			const response = await deleteTableRequest({
				tableName,
				schemaName,
				db: selectedDatabase,
				cascade,
			});

			return response.data.data;
		},
		onSuccess: async (result, { tableName }) => {
			await queryClient.invalidateQueries({ queryKey: tableKeys.lists() });

			if (!result.fkViolation) forgetTable(queryClient, tableName);
		},
	});

	const deleteTable = (table: TableRef) =>
		toast
			.promise(deleteTableAsync({ ...table, cascade: false }), {
				loading: "Deleting table...",
				success: (result) =>
					result.fkViolation
						? `Table "${table.tableName}" has related records`
						: `Deleted table "${table.tableName}" with ${result.deletedCount} rows`,
				error: (error: ApiError) => apiErrorMessage(error, "Failed to delete table"),
			})
			.unwrap()
			.catch(() => undefined);

	const forceDeleteTable = (table: TableRef) =>
		toast
			.promise(deleteTableAsync({ ...table, cascade: true }), {
				loading: "Deleting table...",
				success: (result) =>
					`Force deleted table "${table.tableName}" with ${result.deletedCount} rows`,
				error: (error: ApiError) => apiErrorMessage(error, "Failed to delete table"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		deleteTable,
		forceDeleteTable,
		isDeletingTable,
	};
};
