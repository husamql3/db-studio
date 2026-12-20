import { cn } from "@db-studio/ui/utils";
import {
	type Cell,
	type ColumnSizingState,
	flexRender,
	type Row,
	type TableMeta,
} from "@tanstack/react-table";
import type { VirtualItem } from "@tanstack/react-virtual";
import { Maximize2 } from "lucide-react";
import { memo } from "react";
import type { TableRecord } from "@/features/tables/table.types";
import { useLiveModeStore } from "../stores/live-mode.store";
import { SELECT_COLUMN_ID } from "./table-selector";

interface TableBodyRowProps {
	row: Row<TableRecord>;
	/** The row's cells in column order; new when the columns change. */
	cells: Cell<TableRecord, unknown>[];
	/** Not read here, but what the row selector shows. */
	isSelected: boolean;
	/** Not read here, but what each cell's width reads through its column. */
	columnSizing: ColumnSizingState;
	/** What the cells read through the table: the focused, edited and selected cells. */
	tableMeta: TableMeta<TableRecord> | undefined;
	virtualColumns: VirtualItem[];
	virtualPaddingLeft: number | undefined;
	virtualPaddingRight: number | undefined;
	virtualRow: VirtualItem;
	/** The row menu is open for this row. */
	isMenuOpen: boolean;
}

/** Memoized so a vertical scroll renders only the rows coming into view. */
export const TableBodyRow = memo(function TableBodyRow({
	row,
	cells,
	tableMeta,
	virtualColumns,
	virtualPaddingLeft,
	virtualPaddingRight,
	virtualRow,
	isMenuOpen,
}: TableBodyRowProps) {
	const isRowHighlighted = useLiveModeStore((state) => state.highlightedRowIds.has(row.id));

	return (
		<tr
			data-index={virtualRow.index}
			data-state={isMenuOpen ? "open" : undefined}
			key={row.id}
			className={cn(
				"group/row flex absolute w-fit border-b items-center justify-between text-sm hover:bg-accent/20 data-[state=open]:bg-accent/40 [&_svg]:size-4",
				isRowHighlighted &&
					"bg-emerald-500/15 dark:bg-emerald-500/20 transition-colors duration-1000 ease-in-out",
			)}
			style={{
				height: virtualRow.size,
				transform: `translateY(${virtualRow.start}px)`, //this should always be a `style` as it changes on scroll
			}}
		>
			{virtualPaddingLeft ? (
				<td style={{ display: "flex", width: virtualPaddingLeft }} />
			) : null}
			{virtualColumns.map((vc) => {
				const cell = cells[vc.index];

				return (
					<td
						key={cell.id}
						data-column-id={cell.column.id === SELECT_COLUMN_ID ? undefined : cell.column.id}
						className="group relative flex self-stretch border-r border-border"
						style={{ width: cell.column.getSize() }}
					>
						{flexRender(cell.column.columnDef.cell, cell.getContext())}
						{cell.column.id === SELECT_COLUMN_ID && (
							<button
								type="button"
								// Space opens row details from the focused cell, so the button stays off the Tab order.
								tabIndex={-1}
								className="absolute right-1 top-1/2 inline-flex size-5 -translate-y-1/2 items-center justify-center text-muted-foreground opacity-0 transition-opacity hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none group-hover/row:opacity-100"
								onClick={() => tableMeta?.onRowDetailsOpen?.(virtualRow.index)}
								aria-label="Open row details"
								title="Open row details (Space)"
							>
								<Maximize2 className="size-3.5!" />
							</button>
						)}
					</td>
				);
			})}
			{virtualPaddingRight ? (
				<td style={{ display: "flex", width: virtualPaddingRight }} />
			) : null}
		</tr>
	);
});
