import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableData } from "@/hooks/use-table-data";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import type { TableRef } from "@/utils/table-id";
import { useEditScope } from "../hooks/use-edit-scope";
import { useGridPage } from "../hooks/use-grid-url";
import { useLiveTable } from "../hooks/use-live-table";
import { useTableModel } from "../hooks/use-table-model";
import { useRowDetailsStore } from "../stores/row-details.store";
import { DeleteRowsDialogs } from "./delete-rows-dialogs";
import { FkPreviewDrawer } from "./fk-preview-drawer";
import { TableHeader } from "./header/table-header";
import { RowDetailsSheet } from "./row-details-sheet";
import { TableDocumentView } from "./table-document-view";
import { TableEmptyState } from "./table-empty-state";
import { TableErrorState } from "./table-error-state";
import { TableGrid } from "./table-grid";
import { TableLoadingState } from "./table-loading-state";
import { UnsavedRowGuardDialog } from "./unsaved-row-guard-dialog";

/**
 * The sidebar's row counts run a COUNT per table, so Live mode refreshes them on this cadence
 * rather than on every one-second poll.
 */
const LIVE_COUNTS_REFRESH_MS = 10_000;

export const TableTabContainer = ({ tableName, schemaName }: TableRef) => {
	const engine = useDatabaseEngine();
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { tableData, pageKey, isLoadingTableData, errorTableData, refetchTableData } =
		useTableData(useGridPage({ tableName, schemaName }));

	const { tableCols, isLoadingTableCols, errorTableCols, refetchTableCols } = useTableCols({
		tableName,
		schemaName,
	});

	const editScope = useEditScope({ tableName, schemaName }, tableCols);

	const tableDataRows = useMemo<TableRecord[]>(() => tableData?.data || [], [tableData?.data]);

	const { table, selectedRows, setRowSelection, isEditingCell } = useTableModel({
		tableName,
		schemaName,
		tableCols,
		tableDataRows,
	});

	// Visible-order rows for the details sheet. useReactTable keeps a stable
	// table instance (setOptions per render), so the memo must key on the
	// row-model output itself, not the table, or the sheet keeps stale rows.
	const rowModel = table.getRowModel();

	const visibleRows = useMemo(
		() => rowModel.rows.map((gridRow) => gridRow.original),
		[rowModel],
	);

	// The screen remounts this per table, so an open row never carries over to the next one.
	useEffect(() => () => useRowDetailsStore.getState().closeRowDetails(), []);

	const countsRefreshedAtRef = useRef(0);

	useLiveTable({
		keyColumns: editScope.keyColumns,
		tableDataRows,
		refetchTableData: () => {
			if (Date.now() - countsRefreshedAtRef.current >= LIVE_COUNTS_REFRESH_MS) {
				countsRefreshedAtRef.current = Date.now();
				void queryClient.refetchQueries(
					{ queryKey: tableKeys.list(selectedDatabase), exact: true },
					{ cancelRefetch: false },
				);
			}

			return refetchTableData();
		},
		isEditingCell,
	});

	const isLoading = isLoadingTableData || isLoadingTableCols;

	const hasInitialLoadError =
		(!tableData && !!errorTableData) || (!tableCols && !!errorTableCols);

	// One toolbar above every body, so it stays mounted while a page loads, fails or comes back
	// empty, and filters can still be changed or cleared. Remounting it on an error would add
	// observers to the failed query, and React Query retries a failed query when an observer mounts.
	// The guard stays with it: the staged edits the toolbar offers to save outlive the grid.
	return (
		<div className="flex-1 w-full flex flex-col overflow-hidden">
			<TableHeader
				activeEditor={isEditingCell ? table.options.meta?.activeEditor : undefined}
				selectedRows={selectedRows}
				setRowSelection={setRowSelection}
				tableName={tableName}
				schemaName={schemaName}
			/>
			<UnsavedRowGuardDialog scopeId={editScope.id} />
			{isLoading ? (
				<TableLoadingState />
			) : hasInitialLoadError ? (
				<TableErrorState
					tableName={tableName}
					errorTableData={errorTableData}
					errorTableCols={errorTableCols}
					onRetry={() => {
						void refetchTableData();
						void refetchTableCols();
					}}
				/>
			) : !tableData?.data.length ? (
				// An empty page keeps its column headers, as the query runner does; a document collection
				// can have no fields to show, so it keeps the bare empty state.
				engine?.dataModel !== "document" && tableCols?.length ? (
					<TableGrid
						table={table}
						tableName={tableName}
						schemaName={schemaName}
						pageKey={pageKey}
					>
						{/* Sticky, so it stays centred while wide headers scroll sideways. */}
						<div className="sticky left-0 flex w-full h-[calc(100%-2.25rem)]">
							<TableEmptyState tableName={tableName} />
						</div>
					</TableGrid>
				) : (
					<TableEmptyState tableName={tableName} />
				)
			) : engine?.dataModel === "document" ? (
				<TableDocumentView
					tableName={tableName}
					schemaName={schemaName}
					rows={tableDataRows}
				/>
			) : (
				<>
					<TableGrid
						table={table}
						tableName={tableName}
						schemaName={schemaName}
						pageKey={pageKey}
					/>
					<RowDetailsSheet
						tableName={tableName}
						schemaName={schemaName}
						rows={visibleRows}
					/>
					<DeleteRowsDialogs
						tableName={tableName}
						schemaName={schemaName}
						onDeleted={() => {
							setRowSelection({});
							useRowDetailsStore.getState().closeRowDetails();
						}}
					/>
					<FkPreviewDrawer />
				</>
			)}
		</div>
	);
};
