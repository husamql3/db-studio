import { Spinner } from "@db-studio/ui/spinner";
import { SidebarListTablesItem } from "@/components/sidebar/sidebar-list-tables-item";
import type { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useTablesList } from "@/hooks/use-tables-list";
import { tableId } from "@/utils/table-id";

export const SidebarListTables = ({
	search,
	schemaPrefix,
	inSchema,
}: Pick<ReturnType<typeof useSchemaChoice>, "schemaPrefix" | "inSchema"> & {
	search: string;
}) => {
	const { tablesList = [], isLoadingTablesList, errorTablesList } = useTablesList();

	const filteredTables = tablesList.filter(
		(table) =>
			inSchema(table.schemaName) &&
			table.tableName.toLowerCase().includes(search.toLowerCase()),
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
							schemaPrefix={schemaPrefix(table.schemaName)}
							tableName={table.tableName}
							rowCount={table.rowCount}
							rowCountEstimated={table.rowCountEstimated}
						/>
					))}
				</ul>
			) : search ? (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables match “{search}”
				</div>
			) : (
				<div className="flex-1 overflow-y-auto pb-3 h-full flex items-center justify-center">
					No tables available
				</div>
			)}
		</div>
	);
};
