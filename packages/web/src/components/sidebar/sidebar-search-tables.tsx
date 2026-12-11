import { Button } from "@db-studio/ui/button";
import { Plus } from "lucide-react";
import { useQueryState } from "nuqs";
import { SidebarSearchInput } from "@/components/sidebar/sidebar-search-input";
import { useSchemaLockReason } from "@/features/connections";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";

export const SidebarSearchTables = () => {
	const [searchTerm, setSearchTerm] = useQueryState(CONSTANTS.SIDEBAR_SEARCH, {
		defaultValue: "",
	});

	const { openOverlay } = useOverlayStore();
	const schemaLock = useSchemaLockReason();

	return (
		<div className="flex items-center gap-2 px-3 pb-3 pt-2">
			<SidebarSearchInput
				placeholder="Search tables"
				value={searchTerm}
				onChange={(e) => setSearchTerm(e.target.value.trim())}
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
