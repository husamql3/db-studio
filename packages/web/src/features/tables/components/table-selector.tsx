import { Checkbox } from "@db-studio/ui/checkbox";
import type { ColumnDef } from "@tanstack/react-table";
import type { TableRecord } from "@/features/tables/table.types";

/** No table column can be named this: database identifiers cannot hold NUL. */
export const SELECT_COLUMN_ID = "\u0000select";

export const selectorColumn: ColumnDef<TableRecord, unknown> = {
	id: SELECT_COLUMN_ID,
	header: ({ table }) => (
		<div className="w-full h-full flex items-center justify-center">
			<Checkbox
				checked={table.getIsAllRowsSelected()}
				disabled={table.getRowModel().rows.length === 0}
				onCheckedChange={() => table.toggleAllRowsSelected()}
			/>
		</div>
	),
	cell: ({ row }) => (
		<div className="w-full h-full flex items-center justify-center">
			<Checkbox
				checked={row.getIsSelected()}
				onCheckedChange={() => row.toggleSelected()}
			/>
		</div>
	),
	size: 64,
	minSize: 64,
	maxSize: 64,
	enableSorting: false,
	enableResizing: false,
};
