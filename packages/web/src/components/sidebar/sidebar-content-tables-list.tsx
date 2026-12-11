import { ScrollArea } from "@db-studio/ui/scroll-area";
import { useState } from "react";
import { SidebarListTables } from "@/components/sidebar/sidebar-list-tables";
import { SidebarSchemaSelect } from "@/components/sidebar/sidebar-schema-select";
import { SidebarSearchTables } from "@/components/sidebar/sidebar-search-tables";
import { useSchemaChoice } from "@/hooks/use-schema-choice";
import { useTablesList } from "@/hooks/use-tables-list";
import { useDatabaseStore } from "@/stores/database.store";
import { CONSTANTS } from "@/utils/constants";

export const SidebarContentTablesList = () => {
	const { selectedDatabase } = useDatabaseStore();

	return <TablesList key={selectedDatabase} />;
};

// The filters live here, not in the URL: table links replace the whole search.
const TablesList = () => {
	const [search, setSearch] = useState("");
	const [selectedSchema, setSelectedSchema] = useState<string>(CONSTANTS.ALL_SCHEMAS);
	const { tablesList = [] } = useTablesList();

	const { schemas, showDropdown, schema, schemaPrefix, inSchema } = useSchemaChoice(
		tablesList,
		selectedSchema,
	);

	return (
		<>
			{showDropdown && (
				<SidebarSchemaSelect
					schemas={schemas}
					value={schema}
					onChange={setSelectedSchema}
				/>
			)}
			<SidebarSearchTables
				search={search}
				onSearchChange={setSearch}
			/>
			<ScrollArea className="flex-1 overflow-y-auto pb-3 block h-full w-full">
				<SidebarListTables
					search={search.trim()}
					schemaPrefix={schemaPrefix}
					inSchema={inSchema}
				/>
			</ScrollArea>
		</>
	);
};
