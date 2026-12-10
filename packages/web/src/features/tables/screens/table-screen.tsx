import { useEffect } from "react";
import { AddRecordForm, BulkInsertSheet } from "@/features/records";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { useDatabaseStore } from "@/stores/database.store";
import { useRecentTablesStore } from "@/stores/recent-tables.store";
import { tableId } from "@/utils/table-id";
import { TableTab } from "../components/table-tab";

export const TableScreen = ({ tableName }: { tableName: string }) => {
	// Remount per table, so pending edits and selection never carry over to a same-named table.
	const schemaName = useTableSchemaName();
	const { selectedDatabase } = useDatabaseStore();
	const { visitTable } = useRecentTablesStore();

	// Feeds the command palette's recent tables, whichever way the table was opened.
	useEffect(() => {
		if (selectedDatabase) visitTable(selectedDatabase, tableId({ schemaName, tableName }));
	}, [selectedDatabase, schemaName, tableName, visitTable]);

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
