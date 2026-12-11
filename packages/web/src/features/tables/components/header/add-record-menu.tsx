import { Button } from "@db-studio/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { Plus } from "lucide-react";
import { openAddRecord } from "@/features/records";
import { useOverlayStore } from "@/stores/overlay.store";
import { useTableCapabilities } from "../../hooks/use-table-capabilities";

export const AddRecordMenu = () => {
	const { openOverlay } = useOverlayStore();
	const { insertReason } = useTableCapabilities();

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					size="segment"
					type="button"
					variant="default"
					className="border-l-0 border-r border-border"
					aria-label="Add records to the table"
					disabled={Boolean(insertReason)}
					title={insertReason}
				>
					<Plus />
					Add Record
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent
				align="start"
				className="w-48"
			>
				<DropdownMenuItem onClick={() => openAddRecord()}>Add Record</DropdownMenuItem>
				<DropdownMenuItem onClick={() => openOverlay("records.bulk-insert-csv")}>
					Add data from CSV
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => openOverlay("records.bulk-insert-excel")}>
					Add data from Excel
				</DropdownMenuItem>
				<DropdownMenuItem onClick={() => openOverlay("records.bulk-insert-json")}>
					Add data from JSON
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
};
