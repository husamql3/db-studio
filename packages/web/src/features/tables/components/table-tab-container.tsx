import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import type { TableRecord } from "@/features/tables/table.type";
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

	useLiveTable({
		tableName,
		keyColumns: editScope.keyColumns,
		tableDataRows,
		refetchTableData: () => {
			// Each Live poll also refreshes the sidebar row counts.
			void queryClient.refetchQueries(
				{ queryKey: tableKeys.list(selectedDatabase), exact: true },
				{ cancelRefetch: false },
			);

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
		return (
			<div className="size-full flex flex-col">
				<TableHeader
					selectedRows={selectedRows}
					setRowSelection={setRowSelection}
					tableName={tableName}
					schemaName={schemaName}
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
				{!isLoading && !hasInitialLoadError && <TableEmptyState tableName={tableName} />}
			</div>
		);
	}

	if (engine?.dataModel === "document") {
		return (
			<TableDocumentView
				tableName={tableName}
				schemaName={schemaName}
				rows={tableDataRows}
			/>
		);
	}

	return (
		<>
			<TableGrid
				table={table}
				tableName={tableName}
				schemaName={schemaName}
				pageKey={pageKey}
				selectedRows={selectedRows}
				setRowSelection={setRowSelection}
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
			<UnsavedRowGuardDialog scopeId={editScope.id} />
			<FkPreviewDrawer />
		</>
	);
};
