import { Button } from "@db-studio/ui/button";
import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { Plus, Search } from "lucide-react";
import { useQueryState } from "nuqs";
import { useRef } from "react";
import { SIDEBAR_TABLES_LIST_ID } from "@/components/sidebar/sidebar-list-tables";
import { READ_ONLY_REASON, useIsReadOnlyConnection } from "@/features/connections";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useFocusOnSlash } from "@/hooks/use-focus-on-slash";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";

export const SidebarSearchTables = () => {
	const inputRef = useRef<HTMLInputElement>(null);

	const [searchTerm, setSearchTerm] = useQueryState(CONSTANTS.SIDEBAR_SEARCH, {
		defaultValue: "",
	});

	const { openOverlay } = useOverlayStore();
	const engine = useDatabaseEngine();
	const readOnly = useIsReadOnlyConnection();

	useFocusOnSlash(inputRef);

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
			void setSearchTerm(null);
			event.currentTarget.blur();
		} else {
			return;
		}

		event.preventDefault();
	};

	return (
		<div className="px-3 pb-3 pt-2 space-y-2">
			<div className="flex items-center gap-2">
				<div className="relative min-w-0 flex-1">
					<Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
					<Input
						ref={inputRef}
						variant="outline"
						placeholder="Search tables"
						value={searchTerm ?? ""}
						onChange={(e) => setSearchTerm(e.target.value.trim())}
						onKeyDown={handleKeyDown}
						aria-controls={SIDEBAR_TABLES_LIST_ID}
						className="rounded-sm h-8 pl-8 pr-8"
					/>
					<Kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-xs">/</Kbd>
				</div>
				{engine?.schemaMutation !== false && (
					<Button
						size="icon-lg"
						className="shrink-0 rounded-sm"
						onClick={() => openOverlay("table-builder.create-table")}
						aria-label="Add table"
						disabled={readOnly}
						title={readOnly ? READ_ONLY_REASON : undefined}
					>
						<Plus className="size-4" />
					</Button>
				)}
			</div>
		</div>
	);
};
