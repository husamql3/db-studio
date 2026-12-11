import { ScrollArea } from "@db-studio/ui/scroll-area";
import { SidebarListTables } from "@/components/sidebar/sidebar-list-tables";
import { SidebarSchemaSelect } from "@/components/sidebar/sidebar-schema-select";
import { SidebarSearchTables } from "@/components/sidebar/sidebar-search-tables";
import { useSchemaFilter } from "@/hooks/use-schema-filter";

export const SidebarContentTablesList = () => {
	const { schemas, showDropdown, schema, setSchema } = useSchemaFilter();

	return (
		<>
			{showDropdown && (
				<SidebarSchemaSelect
					schemas={schemas}
					value={schema}
					onChange={setSchema}
				/>
			)}
			<SidebarSearchTables />
			<ScrollArea className="flex-1 overflow-y-auto pb-3 block h-full w-full">
				<SidebarListTables />
			</ScrollArea>
		</>
	);
};
