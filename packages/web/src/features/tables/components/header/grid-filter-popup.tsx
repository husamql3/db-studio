import { FilterPopup } from "@/components/filter-popup";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { useOverlayStore } from "@/stores/overlay.store";
import { useTableFilters } from "../../hooks/use-grid-page";
import { openGridFilter, useGridFilterStore } from "../../stores/grid-filter.store";

/** The grid's filter popup; F on a cell and the column menus open it through the store. */
export const GridFilterPopup = ({ tableName }: { tableName: string }) => {
	const schemaName = useTableSchemaName();
	const { filters, applyFilters } = useTableFilters();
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
