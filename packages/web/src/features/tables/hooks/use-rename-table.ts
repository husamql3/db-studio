import type { RenameTableSchemaType } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
	renameTable as renameTableRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { forgetTable } from "@/shared/query/invalidate-table";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useRenameTable = ({ tableName, schemaName }: TableRef) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: renameTableMutation, isPending: isRenamingTable } = useMutation({
		mutationFn: async (data: RenameTableSchemaType) => {
			const res = await renameTableRequest({
				tableName,
				schemaName,
				data,
				db: selectedDatabase,
			});

			return res.data.data;
		},
		onSuccess: async () => {
			await queryClient.invalidateQueries({ queryKey: tableKeys.lists() });
			forgetTable(queryClient, tableName);
		},
	});

	const renameTable = (data: RenameTableSchemaType) =>
		toast
			.promise(renameTableMutation(data), {
				loading: "Renaming table...",
				success: (message) => message || "Table renamed successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to rename table"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		renameTable,
		isRenamingTable,
	};
};
