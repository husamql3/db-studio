import { Button } from "@db-studio/ui/button";
import type { ApiError } from "@/shared/api";
import { useTableFilters } from "../hooks/use-grid-page";

export const TableErrorState = ({
	tableName,
	errorTableData,
	errorTableCols,
	onRetry,
}: {
	tableName: string;
	errorTableData: Error | null;
	errorTableCols: Error | null;
	onRetry: () => void;
}) => {
	const { filters, applyFilters } = useTableFilters();
	const error = errorTableData || errorTableCols;
	const errorMessage = error?.message || "";

	// SAFETY: both errors come from API requests, and every failed request rejects with ApiError.
	const isTableNotFound =
		errorMessage.includes("does not exist") ||
		errorMessage.includes("404") ||
		(error as ApiError | null)?.status === 404;

	const isNetworkError =
		errorMessage.includes("Network Error") || errorMessage.includes("Failed to fetch");

	let errorTitle = "Something went wrong";
	let errorDescription = errorMessage || "An unexpected error occurred";

	if (isTableNotFound) {
		errorTitle = "Table not found";
		errorDescription =
			errorMessage || `The table "${tableName}" does not exist or has been deleted`;
	} else if (isNetworkError) {
		errorTitle = "Connection failed";
		errorDescription =
			"Unable to connect to the database server. Please check your connection.";
	}

	return (
		<div className="flex-1 flex flex-col items-center justify-center gap-2">
			<div className="text-sm font-medium">{errorTitle}</div>
			<div className="text-sm text-muted-foreground">{errorDescription}</div>
			<div className="flex gap-2 pt-2">
				{filters.length > 0 && (
					<Button
						type="button"
						variant="outline"
						onClick={() => applyFilters([])}
					>
						Clear filters
					</Button>
				)}
				<Button
					type="button"
					variant="outline"
					onClick={onRetry}
				>
					Retry
				</Button>
			</div>
		</div>
	);
};
