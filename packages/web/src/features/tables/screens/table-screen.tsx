import { AddRecordForm, BulkInsertSheet } from "@/features/records";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { tableId } from "@/utils/table-id";
import { TableTabContainer } from "../components/table-tab-container";

export const TableScreen = ({ tableName }: { tableName: string }) => {
	// Remount per table, so pending edits and selection never carry over to a same-named table.
	const schemaName = useTableSchemaName();

	return (
		<main
			key={tableId({ schemaName, tableName })}
			className="flex-1 flex flex-col overflow-hidden"
		>
			<TableTabContainer tableName={tableName} />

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
