import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { useState } from "react";
import { SavedQueriesSidebar, useQueriesStore } from "@/features/saved-queries";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { isKeyValue } from "@/lib/sections";
import { SidebarContentSchemaTree } from "./sidebar-content-schema-tree";

type View = "queries" | "tables";

export const SidebarContentQueriesList = () => {
	const engine = useDatabaseEngine();
	const { queries } = useQueriesStore();
	// Nothing saved yet: the tables are what there is to look at.
	const [view, setView] = useState<View>(queries.length > 0 ? "queries" : "tables");

	// Key-value engines have no tables or columns to browse.
	if (engine && isKeyValue(engine)) return <SavedQueriesSidebar />;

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
			{view === "tables" ? <SidebarContentSchemaTree /> : <SavedQueriesSidebar />}
		</>
	);
};
