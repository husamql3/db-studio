import { Button } from "@db-studio/ui/button";
import { useCallback } from "react";
import type { TableRef } from "@/utils/table-id";
import { useUpdateRecords } from "../../hooks/use-update-records";
import { useUpdateCellStore } from "../../stores/update-cell.store";

export const ClearBtn = (table: TableRef) => {
	const { getUpdateCount, clearUpdates } = useUpdateCellStore();
	const { isSaving, editScope } = useUpdateRecords(table);

	const handleClearUpdates = useCallback(() => {
		clearUpdates(editScope.id);
	}, [clearUpdates, editScope.id]);

	if (getUpdateCount(editScope.id) === 0) {
		return null;
	}

	return (
		<Button
			size="segment"
			type="button"
			variant="secondary"
			className="border-l-0 border-r border-border"
			onClick={handleClearUpdates}
			aria-label="Clear changes to the table"
			disabled={isSaving}
		>
			Clear Changes
		</Button>
	);
};
