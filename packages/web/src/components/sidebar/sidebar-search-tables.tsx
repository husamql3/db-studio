import { Button } from "@db-studio/ui/button";
import { Plus } from "lucide-react";
import { SidebarSearchInput } from "@/components/sidebar-search-input";
import { SIDEBAR_TABLES_LIST_ID } from "@/components/sidebar/sidebar-list-tables";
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

	// Enter opens the first match, ArrowDown moves into the list, Escape clears and leaves.
	const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
		const firstTable = document
			.getElementById(SIDEBAR_TABLES_LIST_ID)
			?.querySelector<HTMLAnchorElement>("a");

		if (event.key === "Enter") {
			firstTable?.click();
		} else if (event.key === "ArrowDown") {
			firstTable?.focus();
		} else if (event.key === "Escape") {
			onSearchChange("");
			event.currentTarget.blur();
		} else {
			return;
		}

		event.preventDefault();
	};

	return (
		<div className="flex items-center gap-2 px-3 pb-3 pt-2">
			<SidebarSearchInput
				placeholder="Search tables"
				value={search}
				onChange={(e) => onSearchChange(e.target.value)}
				onKeyDown={handleKeyDown}
				aria-controls={SIDEBAR_TABLES_LIST_ID}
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
