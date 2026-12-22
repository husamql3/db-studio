import type { Table } from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import type { RefObject } from "react";

// A grid row's height, its bottom border included; each row takes it from the virtualizer.
// Rows are never measured: measuring each mounted row forced a synchronous layout per row on
// every render and scroll.
const ROW_HEIGHT = 33;

/** The sticky header row's height, `h-9`. */
const HEADER_HEIGHT = 36;

export const useRowVirtualizer = (
	count: number,
	scrollRef: RefObject<HTMLDivElement | null>,
) =>
	useVirtualizer<HTMLDivElement, HTMLTableRowElement>({
		count,
		estimateSize: () => ROW_HEIGHT,
		getScrollElement: () => scrollRef.current,
		overscan: 5,
		// Rows scrolled in from below clear the sticky header's offset.
		scrollPaddingEnd: HEADER_HEIGHT,
	});

/**
 * The visible columns of a grid that scrolls in `scrollRef`, and the widths of the columns left
 * unrendered before and after them.
 */
export const useColumnVirtualizer = <TRow>(
	table: Table<TRow>,
	scrollRef: RefObject<HTMLDivElement | null>,
) => {
	const visibleColumns = table.getVisibleLeafColumns();

	const columnVirtualizer = useVirtualizer<HTMLDivElement, HTMLTableCellElement>({
		count: visibleColumns.length,
		estimateSize: (index) => visibleColumns[index].getSize(),
		getScrollElement: () => scrollRef.current,
		horizontal: true,
		overscan: 3,
	});

	const virtualColumns = columnVirtualizer.getVirtualItems();
	const first = virtualColumns[0];
	const last = virtualColumns[virtualColumns.length - 1];

	return {
		columnVirtualizer,
		virtualPaddingLeft: first?.start,
		virtualPaddingRight: last && columnVirtualizer.getTotalSize() - last.end,
	};
};
