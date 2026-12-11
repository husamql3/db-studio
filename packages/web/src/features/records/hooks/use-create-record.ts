import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { posthogAnalytics } from "@/lib/posthog";
import {
	createRecord as createRecordRequest,
	type ApiError,
	apiErrorMessage,
	type RecordValues,
} from "@/shared/api";
import { invalidateTableRows } from "@/shared/query/invalidate-table";
import { useDatabaseStore } from "@/stores/database.store";

export const useCreateRecord = ({
	tableName,
	schemaName,
}: {
	tableName: string;
	schemaName: string | undefined;
}) => {
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { mutateAsync: createRecordMutation, isPending: isCreatingRecord } = useMutation({
		mutationFn: async (data: RecordValues) => {
			const res = await createRecordRequest({
				tableName,
				schemaName,
				data,
				db: selectedDatabase,
			});

			return res.data.data;
		},
		onSuccess: async () => {
			await invalidateTableRows(queryClient, tableName);

			posthogAnalytics.capture("record_created");
		},
	});

	const createRecord = (data: RecordValues) =>
		toast
			.promise(createRecordMutation(data), {
				loading: "Creating record...",
				success: (message) => message || "Record created successfully",
				error: (error: ApiError) => apiErrorMessage(error, "Failed to create record"),
			})
			.unwrap()
			.then(
				() => true,
				() => false,
			);

	return {
		createRecord,
		isCreatingRecord,
	};
};
