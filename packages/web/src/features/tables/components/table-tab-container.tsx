import { cn } from "@db-studio/ui/utils";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef } from "react";
import type { TableRecord } from "@/features/tables/table.type";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useTableCols } from "@/hooks/use-table-cols";
import { useTableData } from "@/hooks/use-table-data";
import { useTableSchemaName } from "@/hooks/use-table-schema-name";
import { tableKeys } from "@/shared/query/keys";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { useEditScope } from "../hooks/use-edit-scope";
import { useGridPage } from "../hooks/use-grid-page";
import { useLiveTable } from "../hooks/use-live-table";
import { useTableModel } from "../hooks/use-table-model";
import { useRowDetailsStore } from "../stores/row-details.store";
import { TableHeader } from "./header/table-header";
import { RowDetailsSheet } from "./row-details-sheet";
import { TableContainer } from "./table-container";
import { TableDocumentView } from "./table-document-view";
import { TableEmptyState } from "./table-empty-state";
import { TableErrorState } from "./table-error-state";
import { TableFooter } from "./table-footer";
import { TableGrid } from "./table-grid";
import { TableLoadingState } from "./table-loading-state";
import { UnsavedRowGuardDialog } from "./unsaved-row-guard-dialog";

/**
 * The sidebar's row counts run a COUNT per table, so Live mode refreshes them on this cadence
 * rather than on every one-second poll.
 */
const LIVE_COUNTS_REFRESH_MS = 10_000;

export const TableTabContainer = ({ tableName }: { tableName: string }) => {
	const engine = useDatabaseEngine();
	const schemaName = useTableSchemaName();
	const queryClient = useQueryClient();
	const { selectedDatabase } = useDatabaseStore();

	const { tableData, pageKey, isLoadingTableData, errorTableData, refetchTableData } =
		useTableData(useGridPage(tableName, schemaName));

	const { tableCols, isLoadingTableCols, errorTableCols, refetchTableCols } = useTableCols({
		tableName,
		schemaName,
	});

	const editScope = useEditScope(tableName, tableCols);

	const tableDataRows = useMemo<TableRecord[]>(() => tableData?.data || [], [tableData?.data]);

	const { table, selectedRows, setRowSelection, isEditingCell } = useTableModel({
		tableName,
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

	// A stale selection must never survive a table switch or unmount.
	useEffect(() => {
		return () => {
			useRowDetailsStore.getState().clearRowDetails();
			const { closeOverlay } = useOverlayStore.getState();
			closeOverlay("tables.row-change-primary-key");
			closeOverlay("tables.row-delete-record");
			closeOverlay("tables.row-discard-changes");
			closeOverlay("tables.row-details");
		};
	}, [tableName]);

	const countsRefreshedAtRef = useRef(0);

	useLiveTable({
		tableName,
		tableCols,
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

	// The toolbar stays mounted while a page loads, fails or comes back empty, so filters can
	// still be changed or cleared. Remounting it on an error would add observers to the failed
	// query, and React Query retries a failed query when an observer mounts.
	if (isLoading || hasInitialLoadError || !tableData?.data.length) {
		const isEmpty = !isLoading && !hasInitialLoadError;
		// An empty page keeps its column headers, as the query runner does; a document
		// collection can have no fields to show, so it keeps the bare empty state.
		const showEmptyGrid = isEmpty && engine?.dataModel !== "document" && !!tableCols?.length;

		return (
			<div className={cn("size-full flex flex-col", showEmptyGrid && "overflow-hidden pb-9")}>
				<TableHeader
					selectedRows={selectedRows}
					setRowSelection={setRowSelection}
					tableName={tableName}
				/>
				{isLoading && <TableLoadingState />}
				{!isLoading && hasInitialLoadError && (
					<TableErrorState
						tableName={tableName}
						errorTableData={errorTableData}
						errorTableCols={errorTableCols}
						onRetry={() => {
							void refetchTableData();
							void refetchTableCols();
						}}
					/>
				)}
				{showEmptyGrid && (
					<>
						<TableContainer
							table={table}
							tableName={tableName}
							pageKey={pageKey}
						>
							{/* Sticky, so it stays centred while wide headers scroll sideways. */}
							<div className="sticky left-0 flex w-full h-[calc(100%-2.25rem)]">
								<TableEmptyState tableName={tableName} />
							</div>
						</TableContainer>
						<TableFooter tableName={tableName} />
					</>
				)}
				{isEmpty && !showEmptyGrid && <TableEmptyState tableName={tableName} />}
			</div>
		);
	}

	if (engine?.dataModel === "document") {
		return (
			<TableDocumentView
				tableName={tableName}
				rows={tableDataRows}
				selectedRows={selectedRows}
				setRowSelection={setRowSelection}
			/>
		);
	}

	return (
		<>
			<TableGrid
				table={table}
				tableName={tableName}
				pageKey={pageKey}
				selectedRows={selectedRows}
				setRowSelection={setRowSelection}
			/>
			<RowDetailsSheet
				tableName={tableName}
				rows={visibleRows}
			/>
			<UnsavedRowGuardDialog scopeId={editScope.id} />
		</>
	);
};
