import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { posthogAnalytics } from "@/lib/posthog";
import {
	bulkInsertRecords as bulkInsertRecordsRequest,
	type ApiError,
	apiErrorMessage,
} from "@/shared/api";
import { invalidateTableRows } from "@/shared/query/invalidate-table";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { BulkInsertFormat } from "../stores/bulk-insert.store";

export const useBulkInsertRecords = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName: string | undefined;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: bulkInsertMutation, isPending: isInserting } = useMutation({
		mutationFn: async ({
			records,
		}: {
			records: Record<string, unknown>[];
			format: BulkInsertFormat;
		}) => {
			const res = await bulkInsertRecordsRequest({
				tableName,
				schemaName,
				records,
				db: selectedDatabase,
			});

			return res.data.data;
		},
		onSuccess: async (_result, { format }) => {
			await Promise.all([
				invalidateTableRows(queryClient, tableName),
				queryClient.invalidateQueries({ queryKey: tableKeys.columnsByTable(tableName) }),
			]);

			if (format !== "auto") posthogAnalytics.capture("bulk_insert", { format });
		},
	});

	/** `format` names the import the records came from, for analytics. */
	const bulkInsertRecords = (records: Record<string, unknown>[], format: BulkInsertFormat) =>
		toast
			.promise(bulkInsertMutation({ records, format }), {
				loading: `Inserting ${records.length} record${records.length !== 1 ? "s" : ""}...`,
				success: (result) =>
					result.failureCount > 0
						? `${result.successCount} records inserted, ${result.failureCount} failed`
						: result.message,
				error: (error: ApiError) => apiErrorMessage(error, "Failed to insert records"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		bulkInsertRecords,
		isInserting,
	};
};
