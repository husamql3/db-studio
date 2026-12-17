import type { OnChangeFn, Row, RowSelectionState } from "@tanstack/react-table";
import { Lock } from "lucide-react";
import { FilterPopup } from "@/components/filter-popup";
import type { ActiveCellEditor, TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import type { TableRef } from "@/utils/table-id";
import { useGridUrl } from "../../hooks/use-grid-url";
import { useTableCapabilities } from "../../hooks/use-table-capabilities";
import { AddRecordMenu } from "./add-record-menu";
import { ClearBtn } from "./clear-btn";
import { ColumnPreferencesMenu } from "./column-preferences-menu";
import { DeleteBtn } from "./delete-btn";
import { LiveModeToggle } from "./live-mode-toggle";
import { RefetchBtn } from "./refetch-btn";
import { ReviewBtn } from "./review-btn";
import { SaveBtn } from "./save-btn";

export const TableHeader = ({
	activeEditor,
	selectedRows,
	setRowSelection,
	tableName,
	schemaName,
}: TableRef & {
	activeEditor?: ActiveCellEditor;
	selectedRows: Row<TableRecord>[];
	setRowSelection: OnChangeFn<RowSelectionState>;
}) => {
	const engine = useDatabaseEngine();
	const canLiveMode = engine?.liveMode ?? false;
	const { tableCols } = useTableCols({ tableName, schemaName });
	const { editReason, deleteReason } = useTableCapabilities(tableCols);

	const { filters, applyFilters } = useGridUrl();

	return (
		<header className="max-h-8 overflow-hidden border-b border-border w-full flex items-center justify-between bg-background sticky top-0 left-0 right-0 z-0">
			<div className="flex items-center ">
				<RefetchBtn
					tableName={tableName}
					schemaName={schemaName}
				/>
				{canLiveMode && <LiveModeToggle />}
				{engine?.filterSort !== false && (
					<FilterPopup
						tableName={tableName}
						schemaName={schemaName}
						filters={filters}
						onApply={applyFilters}
					/>
				)}
				<ColumnPreferencesMenu
					tableName={tableName}
					schemaName={schemaName}
				/>
				<AddRecordMenu />
				<SaveBtn
					activeEditor={activeEditor}
					tableName={tableName}
					schemaName={schemaName}
					setRowSelection={setRowSelection}
					disabledReason={editReason}
				/>
				<ReviewBtn
					tableName={tableName}
					schemaName={schemaName}
				/>
				<ClearBtn
					tableName={tableName}
					schemaName={schemaName}
				/>
				<DeleteBtn
					selectedRows={selectedRows}
					disabledReason={deleteReason}
				/>
			</div>
			{editReason && (
				<p className="flex shrink-0 items-center gap-1.5 px-3 text-xs text-muted-foreground">
					<Lock className="size-3" />
					{editReason}
				</p>
			)}
		</header>
	);
};
