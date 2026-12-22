import { useEffect } from "react";
import { AddRecordForm, BulkInsertSheet } from "@/features/records";
import { DropColumnDialog } from "@/features/schema";
import { useActiveConnection } from "@/hooks/use-database-engine";
import { useDatabaseStore } from "@/stores/database.store";
import { useRecentTablesStore } from "@/stores/recent-tables.store";
import { tableId, type TableRef } from "@/utils/table-id";
import { TableTabContainer } from "../components/table-tab-container";
import { lastTableKey, useLastTableStore } from "../stores/last-table.store";

export const TableScreen = (table: TableRef) => {
	const id = tableId(table);
	const { selectedDatabase } = useDatabaseStore();
	const { visitTable } = useRecentTablesStore();
	const { setLastTable } = useLastTableStore();
	const savedConnectionId = useActiveConnection()?.id;

	// Feeds the command palette's recent tables and the table `/` reopens, whichever way the
	// table was opened.
	useEffect(() => {
		if (!selectedDatabase) return;
		visitTable(selectedDatabase, id);

		if (savedConnectionId) setLastTable(lastTableKey(savedConnectionId, selectedDatabase), id);
	}, [savedConnectionId, selectedDatabase, id, setLastTable, visitTable]);

	return (
		// Remount per table, so pending edits and selection never carry over to a same-named table.
		<main
			key={id}
			className="flex-1 flex flex-col overflow-hidden"
		>
			<TableTabContainer {...table} />

			<AddRecordForm {...table} />
			<BulkInsertSheet {...table} />
			<DropColumnDialog {...table} />
		</main>
	);
};
