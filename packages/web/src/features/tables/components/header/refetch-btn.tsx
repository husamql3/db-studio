import { Button } from "@db-studio/ui/button";
import { RefreshCw } from "lucide-react";
import { useCallback } from "react";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableData } from "@/hooks/use-table-data";
import type { TableRef } from "@/utils/table-id";
import { useGridPage } from "../../hooks/use-grid-url";

export const RefetchBtn = (table: TableRef) => {
	const { refetchTableData, isRefetchingTableData } = useTableData(useGridPage(table));
	const { refetchTableCols, isRefetchingTableCols } = useTableCols(table);

	const handleRefetch = useCallback(() => {
		Promise.all([refetchTableData(), refetchTableCols()]);
	}, [refetchTableData, refetchTableCols]);

	return (
		<Button
			size="icon-segment"
			type="button"
			variant="ghost"
			className="border-l-0 border-r border-border text-muted-foreground hover:text-foreground hover:bg-muted/60"
			onClick={handleRefetch}
			aria-label="Refetch table data and columns"
			disabled={isRefetchingTableData || isRefetchingTableCols}
		>
			<RefreshCw />
		</Button>
	);
};
