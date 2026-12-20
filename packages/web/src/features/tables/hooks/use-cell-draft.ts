import type { ColumnInfoSchemaType } from "@db-studio/shared/types";
import type { Cell, Table } from "@tanstack/react-table";
import { useImperativeHandle, useRef, useState } from "react";
import { cellText, parseCellText, readCellValue } from "@/utils/cell-codec";
import { useUpdateCellStore } from "../stores/update-cell.store";
import type { NavigationDirection, TableRecord } from "../table.types";

/**
 * One grid cell's edit: the value the cell shows (its draft, else the stored value), the text its
 * editor holds, and the ways an edit ends. The column's codec reads the typed text; text left as
 * it started stages nothing, so confirming a NULL cell keeps it NULL.
 */
export const useCellDraft = ({
	cell,
	table,
	column,
	isEditing,
	toText = cellText,
	typedStart,
}: {
	cell: Cell<TableRecord, unknown>;
	table: Table<TableRecord>;
	column: ColumnInfoSchemaType;
	isEditing: boolean;
	/** The text an edit of `value` starts from. */
	toText?: (value: unknown) => string;
	/**
	 * The text an edit opened by typing `key` on the closed cell starts from, replacing the value;
	 * `undefined` keeps the value. Enter, F2 and a double click type no key.
	 */
	typedStart?: (key: string) => string | undefined;
}) => {
	const { setUpdate, clearUpdate, getShownValue } = useUpdateCellStore.getState();
	const meta = table.options.meta;
	const rowData = cell.row.original;
	// Re-renders the cell when its own draft changes, and only then.
	useUpdateCellStore((state) =>
		meta ? state.getUpdate(rowData, column.columnName, meta.editScope) : null,
	);
	const original = readCellValue(cell.getValue(), column);
	const value = meta ? getShownValue(rowData, column, meta.editScope) : original;
	const start = toText(value);

	const [text, setText] = useState(start);
	// The text this edit opened with: a value staged during the edit (a picked date) changes
	// `start`, and the untouched text must not then read as typed.
	const [opening, setOpening] = useState(start);
	const [open, setOpen] = useState(false);
	// Edits opened so far, and the last one that ended: closing an editor blurs it, and that blur
	// must not end the same edit again.
	const [opened, setOpened] = useState(0);
	const ended = useRef(0);

	// Follow the grid's editing state; each edit starts from the text of the value the cell shows,
	// or from the key typed to open it.
	if (isEditing !== open) {
		if (isEditing) {
			const key = meta?.editingCell?.initialText;
			setText((key !== undefined && typedStart?.(key)) || start);
			setOpening(start);
			setOpened(opened + 1);
		}

		setOpen(isEditing);
	}

	const typed = text === opening ? undefined : parseCellText(text, column);
	const error = typed && "error" in typed ? typed.error : undefined;

	const stage = (next: unknown) => {
		if (meta) setUpdate(rowData, column.columnName, next, original, meta.editScope);
	};

	const end = (direction?: NavigationDirection) => {
		ended.current = opened;
		setOpen(false);
		meta?.onCellEditingStop?.({ direction });
	};

	const commit = (next: unknown, direction?: NavigationDirection) => {
		stage(next);
		end(direction);
	};

	const save = (direction?: NavigationDirection) => {
		if (ended.current === opened) return true;

		if (error) return false;

		if (typed && "value" in typed) commit(typed.value, direction);
		else end(direction);

		return true;
	};

	useImperativeHandle(open ? meta?.activeEditor : null, () => save);

	return {
		value,
		open,
		text,
		setText,
		/** Why the typed text is no value of the column. */
		error,
		/** Stages a value without ending the edit. */
		stage,
		end,
		/** Stages a value and ends the edit. */
		commit,
		/** Confirms the typed text; text the column cannot take keeps the editor open. */
		save,
		/** Focus left the editor: the typed text is staged, or dropped when the column cannot take it. */
		leave: () => {
			if (ended.current === opened) return;

			if (typed && "value" in typed) commit(typed.value);
			else end();
		},
		/** Drops the cell's draft, also one staged before this edit. */
		cancel: () => {
			if (meta) clearUpdate(rowData, column.columnName, meta.editScope);
			end();
		},
	};
};
