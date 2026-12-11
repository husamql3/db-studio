import type { Table } from "@tanstack/react-table";
import type { TableRecord } from "@/features/tables/table.types";
import type { TableRef } from "@/utils/table-id";
import { TableContainer } from "./table-container";
import { TableFooter } from "./table-footer";

export const TableGrid = ({
	table,
	tableName,
	schemaName,
	pageKey,
}: TableRef & {
	table: Table<TableRecord>;
	pageKey: string;
}) => (
	<div className="flex-1 w-full flex flex-col overflow-hidden pb-9">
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
