import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { posthogAnalytics } from "@/lib/posthog";
import { type ApiError, apiErrorMessage, updateRecords } from "@/shared/api";
import { invalidateTableRows } from "@/shared/query/invalidate-table";
import { useDatabaseStore } from "@/stores/database.store";
import { CELL_DEFAULT } from "@/utils/cell-codec";
import type { CellUpdate } from "../stores/update-cell.store";
import { useEditScope } from "./use-edit-scope";

type RecordUpdate = Pick<CellUpdate, "rowData" | "columnName" | "newValue">;

/**
 * Saves cell values of the table's records, each record matched on all of its key columns.
 * `isSaving` holds while any save of the table is in flight, from the grid or the row details,
 * so nothing drops the drafts a save is writing.
 */
export const useUpdateRecords = (tableName: string) => {
	const queryClient = useQueryClient();
	const schemaName = useTableSchemaName();
	const { selectedDatabase } = useDatabaseStore();
	const { tableCols } = useTableCols({ tableName, schemaName });
	const editScope = useEditScope(tableName, tableCols);
	const mutationKey = ["records", "update", editScope.id];
	const isSaving = useIsMutating({ mutationKey }) > 0;

	const { mutateAsync } = useMutation({
		mutationKey,
		mutationFn: async (updates: RecordUpdate[]) => {
			const res = await updateRecords({
				tableName,
				schemaName,
				db: selectedDatabase,
				primaryKeys: editScope.keyColumns,
				updates: updates.map(({ rowData, columnName, newValue }) =>
					newValue === CELL_DEFAULT
						? { rowData, columnName, value: null, useDefault: true }
						: { rowData, columnName, value: newValue },
				),
			});

			return res.data.data;
		},
		onSuccess: async () => {
			await invalidateTableRows(queryClient, tableName);

			posthogAnalytics.capture("record_updated");
		},
	});

	const saveRecords = (updates: RecordUpdate[]) =>
		toast
			.promise(mutateAsync(updates), {
				loading: "Saving changes...",
				success: (message) =>
					message || `${updates.length} ${updates.length === 1 ? "change" : "changes"} saved`,
				error: (error: ApiError) => apiErrorMessage(error, "Failed to save changes"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return { saveRecords, isSaving, editScope };
};
