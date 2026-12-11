import { Button } from "@db-studio/ui/button";
import type { ApiError } from "@/shared/api";
import { useGridUrl } from "../hooks/use-grid-url";

export const TableErrorState = ({
	tableName,
	errorTableData,
	errorTableCols,
	onRetry,
}: {
	tableName: string;
	errorTableData: ApiError | null;
	errorTableCols: ApiError | null;
	onRetry: () => void;
}) => {
	const { filters, applyFilters, cursor, goToPage } = useGridUrl();
	const error = errorTableData || errorTableCols;

	let errorTitle = "Something went wrong";
	let errorDescription = error?.message || "An unexpected error occurred";

	if (error?.status === 404) {
		errorTitle = "Table not found";
		errorDescription =
			error.message || `The table "${tableName}" does not exist or has been deleted`;
	} else if (error && error.status === undefined) {
		errorTitle = "Connection failed";
		errorDescription =
			"Unable to connect to the database server. Please check your connection.";
	}

	return (
		<div className="flex-1 flex flex-col items-center justify-center gap-2">
			<div className="text-sm font-medium">{errorTitle}</div>
			<div className="text-sm text-muted-foreground">{errorDescription}</div>
			<div className="flex gap-2 pt-2">
				{/* A page's cursor goes stale when the rows or the sort change under it. */}
				{cursor && (
					<Button
						type="button"
						variant="outline"
						onClick={() => void goToPage(null, null)}
					>
						First page
					</Button>
				)}
				{filters.length > 0 && (
					<Button
						type="button"
						variant="outline"
						onClick={() => void applyFilters([])}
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
