import { Spinner } from "@db-studio/ui/spinner";
import { useQueryState } from "nuqs";
import { SidebarListTablesItem } from "@/components/sidebar/sidebar-list-tables-item";
import { useSchemaFilter } from "@/hooks/use-schema-filter";
import { useTablesList } from "@/hooks/use-tables-list";
import { CONSTANTS } from "@/utils/constants";
import { tableId } from "@/utils/table-id";

export const SidebarListTables = () => {
	const [searchTerm] = useQueryState(CONSTANTS.SIDEBAR_SEARCH, {
		defaultValue: "",
	});

	const { tablesList = [], isLoadingTablesList, errorTablesList } = useTablesList();
	const { schemas, schema } = useSchemaFilter();

	// One schema in view: the dropdown already names it, so the prefix only widens rows.
	const showSchemaName = schema === CONSTANTS.ALL_SCHEMAS && schemas.length > 1;

	const filteredTables = tablesList.filter(
		(table) =>
			(schema === CONSTANTS.ALL_SCHEMAS || table.schemaName === schema) &&
			table.tableName.toLowerCase().includes(searchTerm.toLowerCase()),
	);

	if (isLoadingTablesList) {
		return (
			<div className="flex-1 h-full overflow-y-auto pb-3 flex items-center justify-center">
				<Spinner size="size-6" />
			</div>
		);
	}

	if (errorTablesList) {
		return (
			<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
				Error: {errorTablesList.message}
			</div>
		);
	}

	return (
		<div className="flex-1 overflow-y-auto pb-3">
			{filteredTables.length > 0 ? (
				<ul>
					{filteredTables.map((table) => (
						<SidebarListTablesItem
							key={tableId(table)}
							schemaName={table.schemaName}
							showSchemaName={showSchemaName}
							tableName={table.tableName}
							rowCount={table.rowCount}
							rowCountEstimated={table.rowCountEstimated}
						/>
					))}
				</ul>
			) : searchTerm ? (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables match “{searchTerm}”
				</div>
			) : (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables available
				</div>
			)}
		</div>
	);
};
