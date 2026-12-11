import { Button } from "@db-studio/ui/button";
import { useNavigate } from "@tanstack/react-router";
import { FolderPlus, Plus } from "lucide-react";
import { SidebarSearchInput } from "@/components/sidebar/sidebar-search-input";
import { useQueriesStore } from "../stores/queries.store";

export const SavedQueriesSearch = ({
	search,
	onSearchChange,
}: {
	search: string;
	onSearchChange: (search: string) => void;
}) => {
	const { addQuery, addFolder } = useQueriesStore();
	const navigate = useNavigate();

	const handleAddQuery = () => {
		const queryId = addQuery();
		navigate({ to: "/runner/$queryId", params: { queryId } });
	};

	return (
		<div className="p-3 space-y-2 border-b border-sidebar-border">
			<div className="flex gap-2">
				<Button
					className="flex-1 justify-start h-8"
					onClick={handleAddQuery}
				>
					<Plus className="size-4" />
					Add Query
				</Button>
				<Button
					className="flex-1 justify-start h-8"
					onClick={() => addFolder("New Folder")}
				>
					<FolderPlus className="size-4" />
					Add Folder
				</Button>
			</div>

			<SidebarSearchInput
				placeholder="Search queries"
				value={search}
				onChange={(e) => onSearchChange(e.target.value)}
			/>
		</div>
	);
};
