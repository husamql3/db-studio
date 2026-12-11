import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { useState } from "react";
import { SavedQueriesList, SavedQueriesSearch } from "@/features/saved-queries";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { isKeyValue } from "@/lib/sections";
import { SidebarContentSchemaTree } from "./sidebar-content-schema-tree";

type View = "queries" | "tables";

export const SidebarContentQueriesList = () => {
	const engine = useDatabaseEngine();
	const [view, setView] = useState<View>("queries");
	// Here, not in the URL: saved-query links replace the whole search.
	const [search, setSearch] = useState("");

	const queries = (
		<>
			<SavedQueriesSearch
				search={search}
				onSearchChange={setSearch}
			/>
			<SavedQueriesList search={search} />
		</>
	);

	// Key-value engines have no tables or columns to browse.
	if (engine && isKeyValue(engine)) return queries;

	return (
		<>
			<div className="px-3 pt-3">
				<ToggleGroup
					type="single"
					variant="outline"
					className="w-full"
					value={view}
					onValueChange={(value: View | "") => {
						if (value) setView(value);
					}}
					aria-label="Sidebar view"
				>
					<ToggleGroupItem
						value="queries"
						className="flex-1"
					>
						Queries
					</ToggleGroupItem>
					<ToggleGroupItem
						value="tables"
						className="flex-1"
					>
						Tables
					</ToggleGroupItem>
				</ToggleGroup>
			</div>
			{view === "tables" ? <SidebarContentSchemaTree /> : queries}
		</>
	);
};
