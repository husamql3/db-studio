import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import { type ColumnDef, getCoreRowModel, useReactTable } from "@tanstack/react-table";
import { useQueryState } from "nuqs";
import { type MouseEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
	CellRange,
	EditingCell,
	NavigationDirection,
	TableRecord,
} from "@/features/tables/table.type";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useOverlayStore } from "@/stores/overlay.store";
import { CONSTANTS } from "@/utils/constants";
import { TableCell } from "../components/table-cell";
import { TableSelector } from "../components/table-selector";
import { openGridFilter } from "../stores/grid-filter.store";
import { useRowDetailsStore } from "../stores/row-details.store";
import { toColumnDef } from "../utils/column-def";
import { getRecordKey } from "../utils/table-diff";
import { useColumnPreferences } from "./use-column-preferences";
import { useEditScope } from "./use-edit-scope";
import { useRowMutation } from "./use-row-mutation";

/**
 * Where focus stays when a table opens: a text field, or an open dialog, menu or popover. Not
 * any `role="dialog"`: the sidebar is an always-open sheet.
 */
const FOCUS_KEEPERS =
	"input, textarea, select, [contenteditable='true'], [data-slot='dialog-content'], [role='alertdialog'], [role='menu'], [role='listbox'], [data-radix-popper-content-wrapper]";

export const useTableModel = ({
	tableName,
	tableCols,
	tableDataRows,
}: {
	tableName: string;
	tableCols?: ColumnInfoSchemaType[];
	tableDataRows: TableRecord[];
}) => {
	const [sort] = useQueryState(CONSTANTS.TABLE_STATE_KEYS.SORT);
	const [order] = useQueryState(CONSTANTS.TABLE_STATE_KEYS.ORDER);
	const { canMutateRows, rowMutationReason } = useRowMutation(tableCols);
	const engine = useDatabaseEngine();
	const cellDefault = engine?.cellDefault ?? false;
	const onColumnFilter = engine?.filterSort === false ? undefined : openGridFilter;
	const editScope = useEditScope(tableName, tableCols);

	const [rowSelection, setRowSelection] = useState<Record<string, boolean>>({});
	const [columnSizing, setColumnSizing] = useState<Record<string, number>>({});

	const [focusedCell, setFocusedCell] = useState<{
		rowIndex: number;
		columnId: string;
	} | null>(null);

	const [editingCell, setEditingCell] = useState<EditingCell | null>(null);

	const [selection, setSelection] = useState<CellRange | null>(null);
	const isDragging = useRef(false);

	const { visibleColumns } = useColumnPreferences({ tableName, tableCols });

	const visibleCols = useMemo(() => {
		if (!tableCols) return undefined;
		const byName = new Map(tableCols.map((col) => [col.columnName, col]));

		return visibleColumns
			.map((name) => byName.get(name))
			.filter((col): col is ColumnInfoSchemaType => !!col);
	}, [tableCols, visibleColumns]);

	const selectorColumn = useMemo(() => TableSelector(), []);

	const columns = useMemo<ColumnDef<TableRecord, unknown>[]>(
		() => [
			selectorColumn,
			...(visibleCols?.map((col) => toColumnDef(col, cellDefault)) ?? []),
		],
		[visibleCols, selectorColumn, cellDefault],
	);

	useEffect(() => {
		setRowSelection({});
	}, [tableName]);

	useEffect(() => {
		if (!canMutateRows) setEditingCell(null);
	}, [canMutateRows]);

	// The server sorts the page; the state only marks the sorted column's header.
	const sorting = useMemo(
		() => (sort && order ? [{ id: sort, desc: order === "desc" }] : []),
		[sort, order],
	);

	// Rows and columns move under a range when the data, sort or visible columns change.
	useEffect(() => {
		setSelection(null);
	}, [tableDataRows, sorting, visibleCols]);

	const handleCellClick = useCallback((rowIndex: number, columnId: string) => {
		setFocusedCell({ rowIndex, columnId });
	}, []);

	const handleCellDoubleClick = useCallback(
		(rowIndex: number, columnId: string) => {
			if (canMutateRows) setEditingCell({ rowIndex, columnId });
		},
		[canMutateRows],
	);

	const handleCellEditingStart = useCallback(
		(rowIndex: number, columnId: string, initialText?: string) => {
			if (canMutateRows) setEditingCell({ rowIndex, columnId, initialText });
		},
		[canMutateRows],
	);

	const columnIds = useMemo(
		() => visibleCols?.map((col) => col.columnName) ?? [],
		[visibleCols],
	);

	const rowCount = tableDataRows.length;
	const firstColumnId = columnIds[0];

	// The one cell Tab reaches: the focused cell, else the first data cell.
	const tabStopCell = useMemo(
		() =>
			focusedCell ??
			(rowCount > 0 && firstColumnId ? { rowIndex: 0, columnId: firstColumnId } : null),
		[focusedCell, rowCount, firstColumnId],
	);

	// Opening a table puts the keyboard on its first cell once its rows load, unless the user is
	// typing or working in an overlay.
	const autoFocusedScope = useRef<string | null>(null);

	useEffect(() => {
		if (rowCount === 0 || !firstColumnId || autoFocusedScope.current === editScope.id) return;
		autoFocusedScope.current = editScope.id;

		const active = document.activeElement;

		// A closing overlay, like the command palette that opened this table, holds focus only
		// until it unmounts.
		if (!active?.closest(FOCUS_KEEPERS) || active.closest("[data-state='closed']")) {
			setFocusedCell({ rowIndex: 0, columnId: firstColumnId });
		}
	}, [editScope.id, rowCount, firstColumnId]);

	const handleCellNavigate = useCallback(
		(rowIndex: number, columnId: string, direction: NavigationDirection) => {
			let row = rowIndex;
			let col = columnIds.indexOf(columnId);

			if (direction === "up") row--;
			else if (direction === "down") row++;
			else if (direction === "left") col--;
			else if (direction === "right") col++;
			else if (direction === "home") col = 0;
			else if (direction === "end") col = columnIds.length - 1;

			if (row < 0 || row >= rowCount || col < 0 || col >= columnIds.length) return false;
			setFocusedCell({ rowIndex: row, columnId: columnIds[col] });
			// A range left behind would take the next paste at the old position.
			setSelection(null);

			return true;
		},
		[columnIds, rowCount],
	);

	const handleCellEditingStop = useCallback(
		(opts?: { direction?: NavigationDirection }) => {
			setEditingCell(null);

			if (opts?.direction && editingCell) {
				handleCellNavigate(editingCell.rowIndex, editingCell.columnId, opts.direction);
			}
		},
		[editingCell, handleCellNavigate],
	);

	const handleRowDetailsOpen = useCallback((rowIndex: number) => {
		useRowDetailsStore.getState().selectRowDetails(rowIndex);
		useOverlayStore.getState().openOverlay("tables.row-details");
	}, []);

	// A press starts a range at the cell, Shift extends the current one, and dragging stretches it.
	const handleCellMouseDown = useCallback(
		(rowIndex: number, columnId: string, event: MouseEvent) => {
			if (event.button !== 0) return;
			// No native text selection while dragging across cells; focus the cell ourselves.
			event.preventDefault();
			(event.currentTarget as HTMLElement).focus();
			const cell = { rowIndex, columnId };
			setSelection((current) =>
				event.shiftKey && current
					? { ...current, focus: cell }
					: { anchor: cell, focus: cell },
			);

			if (!event.shiftKey) setFocusedCell(cell);
			isDragging.current = true;
			window.addEventListener("mouseup", () => (isDragging.current = false), { once: true });
		},
		[],
	);

	const handleCellMouseEnter = useCallback((rowIndex: number, columnId: string) => {
		if (isDragging.current) {
			setSelection((current) => current && { ...current, focus: { rowIndex, columnId } });
		}
	}, []);

	const columnIndexes = useMemo(
		() => new Map(visibleCols?.map((col, index) => [col.columnName, index])),
		[visibleCols],
	);

	const getIsCellSelected = useCallback(
		(rowIndex: number, columnId: string) => {
			if (!selection) return false;
			const { anchor, focus } = selection;

			// One cell is the focused cell, not a range.
			if (anchor.rowIndex === focus.rowIndex && anchor.columnId === focus.columnId) {
				return false;
			}

			const column = columnIndexes.get(columnId) ?? -1;

			const [a, b] = [
				columnIndexes.get(anchor.columnId) ?? -1,
				columnIndexes.get(focus.columnId) ?? -1,
			];

			return (
				rowIndex >= Math.min(anchor.rowIndex, focus.rowIndex) &&
				rowIndex <= Math.max(anchor.rowIndex, focus.rowIndex) &&
				column >= Math.min(a, b) &&
				column <= Math.max(a, b)
			);
		},
		[selection, columnIndexes],
	);

	const pkCols = useMemo(
		() => tableCols?.filter((col) => col.isPrimaryKey).map((col) => col.columnName) ?? [],
		[tableCols],
	);

	const getRowId = useCallback((row: TableRecord) => getRecordKey(row, pkCols), [pkCols]);

	const tableMeta = useMemo(
		() => ({
			editScope,
			canMutateRows,
			rowMutationReason,
			focusedCell,
			tabStopCell,
			editingCell,
			selection,
			onCellClick: handleCellClick,
			onCellMouseDown: handleCellMouseDown,
			onCellMouseEnter: handleCellMouseEnter,
			onCellDoubleClick: handleCellDoubleClick,
			onCellEditingStart: handleCellEditingStart,
			onCellEditingStop: handleCellEditingStop,
			onCellNavigate: handleCellNavigate,
			onRowDetailsOpen: handleRowDetailsOpen,
			onColumnFilter,
			getIsCellSelected,
		}),
		[
			editScope,
			canMutateRows,
			rowMutationReason,
			focusedCell,
			tabStopCell,
			editingCell,
			selection,
			handleCellClick,
			handleCellMouseDown,
			handleCellMouseEnter,
			handleCellDoubleClick,
			handleCellEditingStart,
			handleCellEditingStop,
			handleCellNavigate,
			handleRowDetailsOpen,
			onColumnFilter,
			getIsCellSelected,
		],
	);

	const table = useReactTable({
		data: tableDataRows,
		columns,
		defaultColumn: {
			cell: TableCell,
			size: 50,
			minSize: 100,
			maxSize: 500,
		},
		getRowId,
		getCoreRowModel: getCoreRowModel(),
		state: {
			sorting,
			rowSelection,
			columnSizing,
		},
		manualSorting: true,
		enableRowSelection: true,
		enableMultiRowSelection: true,
		enableColumnResizing: true,
		columnResizeMode: "onChange",
		onRowSelectionChange: setRowSelection,
		onColumnSizingChange: setColumnSizing,
		meta: tableMeta,
	});

	return {
		table,
		selectedRows: table.getSelectedRowModel().rows,
		setRowSelection,
		isEditingCell: !!editingCell,
	};
};
