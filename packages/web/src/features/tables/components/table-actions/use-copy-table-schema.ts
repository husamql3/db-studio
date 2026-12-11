import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiErrorMessage, getTableSchema } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";

export const useCopyTableSchema = () => {
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: copyTableSchemaMutation, isPending: isCopyingSchema } = useMutation({
		mutationFn: async ({ tableName, schemaName }: TableRef) => {
			const res = await getTableSchema(tableName, selectedDatabase, schemaName);
			const schema = res.data.data.schema;
			await navigator.clipboard.writeText(schema);

			return schema;
		},
	});

	// The error is the API's or the clipboard's, so it is any Error, not only an ApiError.
	const copyTableSchema = (table: TableRef) =>
		toast.promise(copyTableSchemaMutation(table), {
			loading: "Copying table schema...",
			success: "Table schema copied to clipboard",
			error: (error: Error) => apiErrorMessage(error, "Failed to copy table schema"),
		});

	return {
		copyTableSchema,
		isCopyingSchema,
	};
};
