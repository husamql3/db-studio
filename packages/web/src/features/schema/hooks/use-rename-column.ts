import type { RenameColumnSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	renameColumn as renameColumnRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { invalidateTable } from "@/shared/query/invalidate-table";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useRenameColumn = ({
	tableName,
	schemaName,
	columnName,
}: TableRef & {
	columnName: string;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: renameColumnMutation, isPending: isRenamingColumn } = useMutation({
		mutationFn: async (data: RenameColumnSchemaType) => {
			const res = await renameColumnRequest({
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

	const renameColumn = (data: RenameColumnSchemaType) =>
		toast
			.promise(renameColumnMutation(data), {
				loading: "Renaming column...",
				success: (message) => message || "Column renamed successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to rename column"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		renameColumn,
		isRenamingColumn,
	};
};
