import type { Table } from "@tanstack/react-table";
import type { ReactNode } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import type { TableRef } from "@/utils/table-id";
import { TableContainer } from "./table-container";
import { TableFooter } from "./table-footer";

export const TableGrid = ({
	table,
	tableName,
	schemaName,
	pageKey,
	children,
}: TableRef & {
	table: Table<TableRecord>;
	pageKey: string;
	/** Shown under the header row, e.g. the empty state of a page with no rows. */
	children?: ReactNode;
}) => (
	<div className="flex-1 w-full flex flex-col overflow-hidden pb-9">
		<TableContainer
			table={table}
			tableName={tableName}
			schemaName={schemaName}
			pageKey={pageKey}
		>
			{children}
		</TableContainer>
		<TableFooter
			tableName={tableName}
			schemaName={schemaName}
		/>
	</div>
);
