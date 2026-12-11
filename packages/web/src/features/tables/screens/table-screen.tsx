import { useEffect } from "react";
import { useConnections } from "@/features/connections";
import { AddRecordForm, BulkInsertSheet } from "@/features/records";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { useDatabaseStore } from "@/stores/database.store";
import { useRecentTablesStore } from "@/stores/recent-tables.store";
import { tableId } from "@/utils/table-id";
import { TableTab } from "../components/table-tab";
import { lastTableKey, useLastTableStore } from "../stores/last-table.store";

export const TableScreen = ({ tableName }: { tableName: string }) => {
	// Remount per table, so pending edits and selection never carry over to a same-named table.
	const schemaName = useTableSchemaName();
	const { selectedDatabase } = useDatabaseStore();
	const { visitTable } = useRecentTablesStore();
	const { setLastTable } = useLastTableStore();
	const savedConnectionId = useConnections().active?.id;

	// Feeds the command palette's recent tables and the table `/` reopens, whichever way the
	// table was opened.
	useEffect(() => {
		if (!selectedDatabase) return;
		const id = tableId({ schemaName, tableName });
		visitTable(selectedDatabase, id);

		if (savedConnectionId) setLastTable(lastTableKey(savedConnectionId, selectedDatabase), id);
	}, [savedConnectionId, selectedDatabase, schemaName, tableName, setLastTable, visitTable]);

	return (
		<main
			key={`${schemaName}.${tableName}`}
			className="flex-1 flex flex-col overflow-hidden"
		>
			<TableTab tableName={tableName} />

			<AddRecordForm tableName={tableName} />
			<BulkInsertSheet
				tableName={tableName}
				format="auto"
			/>
			<BulkInsertSheet
				tableName={tableName}
				format="csv"
			/>
			<BulkInsertSheet
				tableName={tableName}
				format="excel"
			/>
			<BulkInsertSheet
				tableName={tableName}
				format="json"
			/>
		</main>
	);
};
