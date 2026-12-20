import type { FilterType } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { DataGrid } from "@db-studio/ui/data-grid";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@db-studio/ui/drawer";
import { Spinner } from "@db-studio/ui/spinner";
import { useNavigate } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink } from "lucide-react";
import { useEffect, useMemo } from "react";
import { copyCellAccessory } from "@/components/copy-button";
import type { TableRecord } from "@/features/tables/table.types";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableData } from "@/hooks/use-table-data";
import { tableLink } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";
import { cellText, readCellValue } from "@/utils/cell-codec";
import { type FkPreview, useFkPreviewStore } from "../stores/fk-preview.store";
import { toColumnDef } from "../utils/column-def";

const close = () => useOverlayStore.getState().closeOverlay("tables.fk-preview");

/** The rows a foreign-key cell of the grid points at, opened with `openFkPreview`. */
export const FkPreviewDrawer = () => {
	const { preview } = useFkPreviewStore();
	const { isOverlayOpen } = useOverlayStore();

	// The preview belongs to the grid on screen, so leaving that grid closes it.
	useEffect(() => close, []);

	return (
		<Drawer
			open={isOverlayOpen("tables.fk-preview")}
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			<DrawerContent className="h-[70vh]">
				{preview && <FkDrawerContent {...preview} />}
			</DrawerContent>
		</Drawer>
	);
};

const FkDrawerContent = ({ tableName, schemaName, columnName, value }: FkPreview) => {
	const { tableCols } = useTableCols({ tableName, schemaName });

	const filter: FilterType = { columnName, operator: "=", value };

	const { tableData, isLoadingTableData } = useTableData({
		tableName,
		schemaName,
		cursor: null,
		direction: null,
		limit: null,
		sorts: [],
		filters: [filter],
	});

	const columns = useMemo<ColumnDef<TableRecord>[]>(
		() =>
			tableCols?.map((col) => ({
				...toColumnDef(col),
				// Read as the grid reads it, so the cell and its copy button show the grid's text.
				accessorFn: (row) => readCellValue(row[col.columnName], col),
				cell: ({ getValue }) => cellText(getValue()),
			})) ?? [],
		[tableCols],
	);

	const navigate = useNavigate();

	const handleNavigate = () => {
		close();
		navigate(tableLink({ tableName, schemaName }, "table", [filter]));
	};

	return (
		<>
			<DrawerHeader className="flex flex-row items-center justify-between py-3">
				<DrawerTitle>{tableName}</DrawerTitle>
				<Button
					variant="outline"
					size="sm"
					onClick={handleNavigate}
				>
					<ExternalLink size={14} />
					Open table
				</Button>
			</DrawerHeader>
			<div className="flex flex-1 overflow-hidden border-t">
				{isLoadingTableData ? (
					<div className="flex items-center justify-center w-full text-sm text-muted-foreground">
						<Spinner />
					</div>
				) : (
					<DataGrid
						columns={columns}
						data={tableData?.data ?? []}
						renderCellAccessory={copyCellAccessory}
					/>
				)}
			</div>
		</>
	);
};
