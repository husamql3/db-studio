import { FilterPopup } from "@/components/filter-popup";
import { useOverlayStore } from "@/stores/overlay.store";
import type { TableRef } from "@/utils/table-id";
import { useGridUrl } from "../../hooks/use-grid-url";
import { openGridFilter, useGridFilterStore } from "../../stores/grid-filter.store";

/** The grid's filter popup; F on a cell and the column menus open it through the store. */
export const GridFilterPopup = ({ tableName, schemaName }: TableRef) => {
	const { filters, applyFilters } = useGridUrl();
	const { isOverlayOpen, closeOverlay } = useOverlayStore();
	const { column } = useGridFilterStore();

	return (
		<FilterPopup
			tableName={tableName}
			schemaName={schemaName}
			filters={filters}
			onApply={applyFilters}
			open={isOverlayOpen("tables.filter")}
			onOpenChange={(open) => (open ? openGridFilter() : closeOverlay("tables.filter"))}
			focusColumn={column ?? undefined}
			shortcut="F"
		/>
	);
};
