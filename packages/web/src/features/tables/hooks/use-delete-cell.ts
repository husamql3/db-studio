import type { DeleteRecordResult } from "@db-studio/shared/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { TableRecord } from "@/features/tables/table.type";
import { useTableCols } from "@/hooks/use-table-cols";
import { posthogAnalytics } from "@/lib/posthog";
import { type ApiError, apiErrorMessage, deleteRecords } from "@/shared/api";
import { invalidateTableRows } from "@/shared/query/invalidate-table";
import { useDatabaseStore } from "@/stores/database.store";
import { rowKeyColumns } from "../utils/row-identity";

export const useDeleteCells = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName: string | undefined;
}) => {
	const queryClient = useQueryClient();
	const { tableCols } = useTableCols({ tableName, schemaName });
	const { selectedDatabase, dbType } = useDatabaseStore();

	const {
		mutateAsync,
		isPending: isDeletingCells,
		reset: resetDeleteResult,
	} = useMutation<DeleteRecordResult, ApiError, { rows: TableRecord[]; force: boolean }>({
		mutationFn: async ({ rows, force }) => {
			// useTableCapabilities refuses a delete unless exactly one column identifies a row.
			const [keyColumn] = rowKeyColumns(tableCols ?? []);

			const { status, data: body } = await deleteRecords({
				tableName,
				schemaName,
				primaryKeys: rows.map((row) => ({ columnName: keyColumn, value: row[keyColumn] })),
				force,
				db: selectedDatabase,
			});

			if ("error" in body) {
				throw Object.assign(new Error(body.error), { status, details: body.details });
			}

			return body.data;
		},
		onSuccess: async (result) => {
			if (result.fkViolation) return;

			await invalidateTableRows(queryClient, tableName);

			if (dbType) posthogAnalytics.capture("record_deleted", { db_type: dbType });
		},
	});

	/**
	 * Resolves with `fkViolation` when other rows reference these; `force` deletes those
	 * referencing rows too.
	 */
	const deleteCells = (rows: TableRecord[], { force = false }: { force?: boolean } = {}) => {
		const promise = mutateAsync({ rows, force });
		toast.promise(promise, {
			loading: "Deleting records...",
			success: (result) =>
				result.fkViolation
					? `Other records reference these records in "${tableName}"`
					: `Deleted ${result.deletedCount} records from "${tableName}"`,
			error: (error: ApiError) => apiErrorMessage(error, "Failed to delete records"),
		});

		return promise;
	};

	return { deleteCells, isDeletingCells, resetDeleteResult };
};
