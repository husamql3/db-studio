import { ToggleGroup, ToggleGroupItem } from "@db-studio/ui/toggle-group";
import { useState } from "react";
import { useIsKeyValue } from "@/hooks/use-is-key-value";
import { useQueriesStore } from "@/stores/queries.store";
import { SidebarContentSchemaTree } from "./sidebar-content-schema-tree";
import { SidebarListQueries } from "./sidebar-list-queries";
import { SidebarSearchQueriesList } from "./sidebar-search-queries-list";

type View = "queries" | "tables";

export const SidebarContentQueriesList = () => {
	const isKeyValue = useIsKeyValue();
	const { queries } = useQueriesStore();
	// Nothing saved yet: the tables are what there is to look at.
	const [view, setView] = useState<View>(queries.length > 0 ? "queries" : "tables");

	// Key-value engines have no tables or columns to browse.
	if (isKeyValue) {
		return (
			<>
				<SidebarSearchQueriesList />
				<SidebarListQueries />
			</>
		);
	}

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
			{view === "tables" ? (
				<SidebarContentSchemaTree />
			) : (
				<>
					<SidebarSearchQueriesList />
					<SidebarListQueries />
				</>
			)}
		</>
	);
};
