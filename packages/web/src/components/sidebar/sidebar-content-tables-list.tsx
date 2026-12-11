import { ScrollArea } from "@db-studio/ui/scroll-area";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@db-studio/ui/select";
import { SidebarListTables } from "@/components/sidebar/sidebar-list-tables";
import { SidebarSearchTables } from "@/components/sidebar/sidebar-search-tables";
import { useSchemaFilter } from "@/hooks/use-schema-filter";
import { CONSTANTS } from "@/utils/constants";

const SidebarSchemaDropdown = () => {
	const { schemas, showDropdown, schema, setSchema } = useSchemaFilter();

	if (!showDropdown) return null;

	return (
		<div className="px-3 pt-3">
			<Select
				value={schema}
				onValueChange={setSchema}
			>
				<SelectTrigger
					variant="outline"
					className="h-8! w-full justify-between rounded-sm"
				>
					<SelectValue placeholder="Select schema" />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={CONSTANTS.ALL_SCHEMAS}>All schemas</SelectItem>
					{schemas.map((schema) => (
						<SelectItem
							key={schema}
							value={schema}
						>
							{schema}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
		</div>
	);
};

export const SidebarContentTablesList = () => {
	return (
		<>
			<SidebarSchemaDropdown />
			<SidebarSearchTables />
			<ScrollArea className="flex-1 overflow-y-auto pb-3 block h-full w-full">
				<SidebarListTables />
			</ScrollArea>
		</>
	);
};
