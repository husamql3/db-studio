import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import type { RowData } from "@tanstack/react-table";
import type { RefObject } from "react";

export type TableRecord = Record<string, unknown>;

/** The open cell stages its draft before a grid save. False keeps an invalid edit open. */
export type ActiveCellEditor = RefObject<(() => boolean) | null>;

/** The table a draft cell edit belongs to, and the columns that tell its rows apart. */
export type EditScope = {
	id: string;
	keyColumns: string[];
};

interface CellPosition {
	rowIndex: number;
	columnId: string;
}

/** The cell being edited; `initialText` is the key typed on the closed cell that opened it. */
export type EditingCell = CellPosition & { initialText?: string };

/** A rectangle of cells between the cell a selection started at and the one it reaches. */
export type CellRange = { anchor: CellPosition; focus: CellPosition };

export type NavigationDirection = "up" | "down" | "left" | "right" | "home" | "end";

declare module "@tanstack/react-table" {
	interface ColumnMeta<TData extends RowData, TValue> {
		/** The table column a grid column shows; the row selector has none. */
		column?: ColumnInfoSchemaType;
		/** The column declares a default and the engine can write it from the grid. */
		hasDefault?: boolean;
	}

	interface TableMeta<TData extends RowData> {
		editScope: EditScope;
		activeEditor?: ActiveCellEditor;
		/** Why the rows cannot be edited; undefined when they can. */
		editReason?: string;
		focusedCell?: CellPosition | null;
		/** The one cell in the Tab order: the focused cell, else the first data cell. */
		tabStopCell?: CellPosition | null;
		editingCell?: EditingCell | null;
		selection?: CellRange | null;

		/** `initialText` is the key typed on the closed cell; Enter, F2 and a double click send none. */
		onCellEditingStart?: (rowIndex: number, columnId: string, initialText?: string) => void;
		/** Moves focus from the cell; false when it is already at the grid's edge. */
		onCellNavigate?: (
			rowIndex: number,
			columnId: string,
			direction: NavigationDirection,
		) => boolean;
		onRowDetailsOpen?: (rowIndex: number) => void;
		/** Opens the filter popup on a new row for the column; absent when the engine cannot filter. */
		onColumnFilter?: (columnId: string) => void;
		onCellClick?: (rowIndex: number, columnId: string, event?: React.MouseEvent) => void;

		getIsCellSelected?: (rowIndex: number, columnId: string) => boolean;

		onCellMouseDown?: (rowIndex: number, columnId: string, event: React.MouseEvent) => void;
		onCellMouseEnter?: (rowIndex: number, columnId: string, event: React.MouseEvent) => void;
		onCellEditingStop?: (opts?: { direction?: NavigationDirection }) => void;
	}
}
