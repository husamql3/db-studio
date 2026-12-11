import { AddRecordForm, BulkInsertSheet } from "@/features/records";
import { DropColumnDialog } from "@/features/schema";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { tableId } from "@/utils/table-id";
import { TableTabContainer } from "../components/table-tab-container";

export const TableScreen = ({ tableName }: { tableName: string }) => {
	const table = { tableName, schemaName: useTableSchemaName() };

	return (
		// Remount per table, so pending edits and selection never carry over to a same-named table.
		<main
			key={tableId(table)}
			className="flex-1 flex flex-col overflow-hidden"
		>
			<TableTabContainer {...table} />

			<AddRecordForm {...table} />
			<BulkInsertSheet {...table} />
			<DropColumnDialog {...table} />
		</main>
	);
};
