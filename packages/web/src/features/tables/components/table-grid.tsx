import { cn } from "@db-studio/ui/utils";
import type { OnChangeFn, Row, RowSelectionState, Table } from "@tanstack/react-table";
import type { TableRecord } from "@/features/tables/table.type";
import type { TableRef } from "@/utils/table-id";
import { TableHeader } from "./header/table-header";
import { TableContainer } from "./table-container";
import { TableFooter } from "./table-footer";

export const TableGrid = ({
	table,
	tableName,
	schemaName,
	pageKey,
	selectedRows,
	setRowSelection,
}: TableRef & {
	table: Table<TableRecord>;
	pageKey: string;
	selectedRows: Row<TableRecord>[];
	setRowSelection: OnChangeFn<RowSelectionState>;
}) => (
	<div className={cn("flex-1 w-full flex flex-col overflow-hidden pb-9")}>
		<TableHeader
			selectedRows={selectedRows}
			setRowSelection={setRowSelection}
			tableName={tableName}
			schemaName={schemaName}
		/>
		<TableContainer
			table={table}
			tableName={tableName}
			schemaName={schemaName}
			pageKey={pageKey}
		/>
		<TableFooter
			tableName={tableName}
			schemaName={schemaName}
		/>
	</div>
);
