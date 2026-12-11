import type { FormatType } from "@db-studio/shared/types";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { posthogAnalytics } from "@/lib/posthog";
import { type ApiError, apiErrorMessage, exportTable } from "@/shared/api";
import { useDatabaseStore } from "@/stores/database.store";
import { downloadBlob } from "@/utils/download-blob";

type ExportFileParams = {
	tableName: string;
	schemaName: string | undefined;
	format: FormatType;
};

export const useExportFile = () => {
	const { selectedDatabase, dbType } = useDatabaseStore();

	const { mutateAsync: exportFileMutation, isPending: isExportingFile } = useMutation<
		void,
		ApiError,
		ExportFileParams
	>({
		mutationFn: async ({ tableName, schemaName, format }: ExportFileParams) => {
			const response = await exportTable({
				tableName,
				schemaName,
				format,
				db: selectedDatabase,
			});

			const contentTypeHeader = response.headers["content-type"];

			// The server names the file: `attachment; filename="…"; filename*=UTF-8''<encoded>`.
			const encodedName = /filename\*=UTF-8''([^;]+)/i.exec(
				String(response.headers["content-disposition"]),
			)?.[1];

			const contentType =
				typeof contentTypeHeader === "string" ? contentTypeHeader : "application/octet-stream";

			downloadBlob(
				new Blob([response.data], { type: contentType }),
				encodedName ? decodeURIComponent(encodedName) : "",
			);

			if (dbType) posthogAnalytics.capture("record_exported", { db_type: dbType, format });
		},
	});

	// The toast reports a failure; the returned toast id never rejects.
	const exportFile = (params: ExportFileParams) =>
		toast.promise(exportFileMutation(params), {
			loading: "Exporting file...",
			success: "File exported successfully",
			error: (error: ApiError) => apiErrorMessage(error, "Failed to export file"),
		});

	return {
		exportFile,
		isExportingFile,
	};
};
