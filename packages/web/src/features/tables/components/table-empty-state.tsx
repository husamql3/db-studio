import { Button } from "@db-studio/ui/button";
import { Plus } from "lucide-react";
import { openAddRecord } from "@/features/records";
import { useTableCapabilities } from "../hooks/use-table-capabilities";
import { useTableFilters } from "../hooks/use-grid-page";

export const TableEmptyState = ({ tableName }: { tableName: string }) => {
	const { filters, applyFilters } = useTableFilters();
	const { insertReason } = useTableCapabilities();

	if (filters.length > 0) {
		return (
			<div className="flex-1 flex flex-col items-center justify-center gap-3">
				<div className="text-sm text-muted-foreground">No rows match the current filters</div>
				<Button
					type="button"
					variant="outline"
					onClick={() => applyFilters([])}
				>
					Clear filters
				</Button>
			</div>
		);
	}

	return (
		<div className="flex-1 flex flex-col items-center justify-center gap-3">
			<div className="text-sm text-muted-foreground">No rows in "{tableName}"</div>
			{!insertReason && (
				<Button
					type="button"
					variant="outline"
					onClick={() => openAddRecord()}
				>
					<Plus />
					Add record
				</Button>
			)}
		</div>
	);
};
