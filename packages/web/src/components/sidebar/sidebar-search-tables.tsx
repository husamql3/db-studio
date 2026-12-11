import { Button } from "@db-studio/ui/button";
import { Plus } from "lucide-react";
import { SidebarSearchInput } from "@/components/sidebar/sidebar-search-input";
import { useSchemaLockReason } from "@/features/connections";
import { useOverlayStore } from "@/stores/overlay.store";

export const SidebarSearchTables = ({
	search,
	onSearchChange,
}: {
	search: string;
	onSearchChange: (search: string) => void;
}) => {
	const { openOverlay } = useOverlayStore();
	const schemaLock = useSchemaLockReason();

	return (
		<div className="flex items-center gap-2 px-3 pb-3 pt-2">
			<SidebarSearchInput
				placeholder="Search tables"
				value={search}
				onChange={(e) => onSearchChange(e.target.value)}
			/>
			<Button
				size="icon-lg"
				className="shrink-0 rounded-sm"
				onClick={() => openOverlay("table-builder.create-table")}
				aria-label="Add table"
				disabled={Boolean(schemaLock)}
				title={schemaLock}
			>
				<Plus className="size-4" />
			</Button>
		</div>
	);
};
