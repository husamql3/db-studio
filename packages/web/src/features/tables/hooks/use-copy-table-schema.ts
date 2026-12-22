import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { type ApiError, apiErrorMessage, getTableSchema } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { copyText } from "@/utils/copy-text";
import type { TableRef } from "@/utils/table-id";

export const useCopyTableSchema = () => {
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: copyTableSchemaMutation, isPending: isCopyingSchema } = useMutation({
		mutationFn: async ({ tableName, schemaName }: TableRef) => {
			const res = await getTableSchema(tableName, selectedDatabase, schemaName);

			return res.data.data.schema;
		},
	});

	const copyTableSchema = (table: TableRef) =>
		toast
			.promise(copyTableSchemaMutation(table), {
				loading: "Copying table schema...",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to copy table schema"),
			})
			.unwrap()
			.then(
				(schema) => copyText(schema, "Table schema copied to clipboard"),
				() => false,
			);

	return {
		copyTableSchema,
		isCopyingSchema,
	};
};
