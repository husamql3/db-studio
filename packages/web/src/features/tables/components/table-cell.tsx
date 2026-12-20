import type { DataTypes } from "@db-studio/shared/types";
import type { Cell, Table } from "@tanstack/react-table";
import type { ComponentType } from "react";
import { CopyButton } from "@/components/copy-button";
import type { TableRecord } from "@/features/tables/table.types";
import { cellText, readCellValue } from "@/utils/cell-codec";
import { useUpdateCellStore } from "../stores/update-cell.store";
import {
	CellContent,
	type CellVariantProps,
	TableBooleanCell,
	TableDateCell,
	TableEnumCell,
	TableForeignKeyCell,
	TableJsonCell,
	TableNumberCell,
	TableTextCell,
} from "./table-cell-variant";
import { TableCellWrapper } from "./table-cell-wrapper";

const EDITORS: Record<DataTypes, ComponentType<CellVariantProps>> = {
	text: TableTextCell,
	array: TableTextCell,
	number: TableNumberCell,
	boolean: TableBooleanCell,
	enum: TableEnumCell,
	date: TableDateCell,
	json: TableJsonCell,
};

export const TableCell = ({
	cell,
	table,
}: {
	cell: Cell<TableRecord, unknown>;
	table: Table<TableRecord>;
}) => {
	const meta = table.options.meta;
	const column = cell.column.columnDef.meta?.column;
	const columnId = cell.column.id;

	// A store selector must return a stable value: a JSON value is parsed anew on every call,
	// its text is not.
	const copyText = useUpdateCellStore((state) =>
		meta && column
			? cellText(state.getShownValue(cell.row.original, column, meta.editScope))
			: "",
	);

	// The server sorts and filters the page, so a row's index is its display position.
	const rowIndex = cell.row.index;

	if (!column) return null;

	const isFocused =
		meta?.focusedCell?.rowIndex === rowIndex && meta?.focusedCell?.columnId === columnId;

	const isEditing =
		meta?.editingCell?.rowIndex === rowIndex && meta?.editingCell?.columnId === columnId;

	const isTabStop =
		meta?.tabStopCell?.rowIndex === rowIndex && meta?.tabStopCell?.columnId === columnId;

	const isSelected = meta?.getIsCellSelected?.(rowIndex, columnId) ?? false;

	// Shown on hover only; the keyboard copies the focused cell with Ctrl+C.
	const copy = (
		<CopyButton
			value={copyText}
			tabIndex={-1}
		/>
	);

	if (meta?.editReason) {
		return (
			<>
				<TableCellWrapper
					cell={cell}
					table={table}
					rowIndex={rowIndex}
					columnId={columnId}
					isEditing={false}
					isFocused={isFocused}
					isTabStop={isTabStop}
					isSelected={isSelected}
					aria-readonly="true"
					title={meta.editReason}
					className="pr-7"
				>
					<CellContent value={readCellValue(cell.getValue(), column)} />
				</TableCellWrapper>
				{copy}
			</>
		);
	}

	const Editor =
		column.isForeignKey && column.referencedTable && column.referencedColumn
			? TableForeignKeyCell
			: EDITORS[column.dataType];

	return (
		<>
			<Editor
				cell={cell}
				table={table}
				column={column}
				rowIndex={rowIndex}
				isEditing={isEditing}
				isFocused={isFocused}
				isTabStop={isTabStop}
				isSelected={isSelected}
			/>
			{copy}
		</>
	);
};
