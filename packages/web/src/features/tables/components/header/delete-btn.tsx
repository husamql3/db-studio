import { Button } from "@db-studio/ui/button";
import type { Row } from "@tanstack/react-table";
import type { TableRecord } from "@/features/tables/table.types";
import { openDeleteRows } from "../../stores/delete-rows.store";

export const DeleteBtn = ({
	selectedRows,
	disabledReason,
}: {
	selectedRows: Row<TableRecord>[];
	disabledReason?: string;
}) => {
	if (selectedRows.length === 0) return null;

	return (
		<Button
			size="segment"
			type="button"
			variant="destructive"
			className="border-l-0 border-r border-border text-white"
			onClick={() => openDeleteRows(selectedRows.map((row) => row.original))}
			aria-label="Delete the selected record"
			disabled={Boolean(disabledReason)}
			title={disabledReason}
		>
			Delete Record
			{selectedRows.length > 1 && (
				<span className="ml-1.5 px-1.5 text-[10px] bg-white/20 border border-white/20 rounded">
					{selectedRows.length}
				</span>
			)}
		</Button>
	);
};
