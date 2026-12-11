import type { DataTypes } from "@db-studio/shared/types";
import type { Cell, Table } from "@tanstack/react-table";
import { type ComponentType, useMemo } from "react";
import { CopyButton } from "@/components/copy-button";
import type { TableRecord } from "@/features/tables/table.type";
import { cellText } from "@/utils/cell-codec";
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

	const draft = useUpdateCellStore((state) =>
		state.getUpdate(cell.row.original, columnId, meta?.editScope),
	);

	// Display position within the current (possibly sorted/filtered) row model.
	// Memoized on the row-model identity + this row's data so the O(N) scan runs
	// at most once per render pass per row model rather than on every cell render.
	const rows = table.getRowModel().rows;

	const rowIndex = useMemo(() => {
		const displayRowIndex = rows.findIndex((row) => row.original === cell.row.original);

		return displayRowIndex >= 0 ? displayRowIndex : cell.row.index;
	}, [rows, cell.row.original, cell.row.index]);

	if (!column) return null;

	const isFocused =
		meta?.focusedCell?.rowIndex === rowIndex && meta?.focusedCell?.columnId === columnId;

	const isEditing =
		meta?.editingCell?.rowIndex === rowIndex && meta?.editingCell?.columnId === columnId;

	const isSelected = meta?.getIsCellSelected?.(rowIndex, columnId) ?? false;
	const copy = <CopyButton value={cellText(draft ? draft.newValue : cell.getValue())} />;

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
					isSelected={isSelected}
					aria-readonly="true"
					title={meta.editReason}
					className="pr-7"
				>
					<CellContent value={cell.getValue()} />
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
				isSelected={isSelected}
			/>
			{copy}
		</>
	);
};
