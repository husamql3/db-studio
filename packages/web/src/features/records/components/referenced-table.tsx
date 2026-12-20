import type { FilterType, SortType } from "@db-studio/shared/types";
import { Button } from "@db-studio/ui/button";
import { Spinner } from "@db-studio/ui/spinner";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@db-studio/ui/table";
import {
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	type Row,
	useReactTable,
} from "@tanstack/react-table";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";
import { FilterPopup } from "@/components/filter-popup";
import { useTableCols } from "@/hooks/use-table-cols";
import { adjacentPages, type PageCursor, useTableData } from "@/hooks/use-table-data";
import { useOverlayStore } from "@/stores/overlay.store";
import { cellText, readCellValue } from "@/utils/cell-codec";
import type { TableRef } from "@/utils/table-id";
import type { RecordFormValues } from "../utils/record-form";
import { ReferencedTableSortPopup } from "./referenced-table-sort-popup";

// The picker keeps its own page, sort and filters, so the grid behind it keeps the URL's.
const PICKER_PAGE_LIMIT = "30";

export const ReferencedTable = ({
	tableName,
	schemaName,
	referencedColumn,
	columnName,
}: TableRef & {
	referencedColumn: string;
	columnName: string;
}) => {
	const { setValue } = useFormContext<RecordFormValues>();
	const { closeOverlay } = useOverlayStore();
	const { tableCols, isLoadingTableCols } = useTableCols({ tableName, schemaName });

	const [page, setPage] = useState<PageCursor | null>(null);

	const [sorts, setSorts] = useState<SortType[]>([]);
	const [filters, setFilters] = useState<FilterType[]>([]);

	const { tableData, isLoadingTableData } = useTableData({
		tableName,
		schemaName,
		cursor: page?.cursor ?? null,
		direction: page?.direction ?? null,
		limit: PICKER_PAGE_LIMIT,
		sorts,
		filters,
	});

	const { next, prev } = adjacentPages(tableData?.meta);

	const handleNextPage = () => {
		if (next) setPage(next);
	};

	const handlePrevPage = () => {
		if (prev) setPage(prev);
	};

	const columns = useMemo(() => {
		return (
			tableCols?.map((item): ColumnDef<Record<string, unknown>> => ({
				// Not accessorKey: a dot in a column's name is not a path.
				id: item.columnName,
				// Read as the grid reads it, so a row shows and picks the grid's text.
				accessorFn: (row) => readCellValue(row[item.columnName], item),
				header: item.columnName,
				cell: ({ getValue }) => (
					<div className="font-medium max-w-[200px] truncate">{cellText(getValue())}</div>
				),
			})) ?? []
		);
	}, [tableCols]);

	const table = useReactTable({
		columns,
		data: tableData?.data ?? [],
		getCoreRowModel: getCoreRowModel(),
	});

	const handleSelectRow = (row: Row<Record<string, unknown>>) => {
		setValue(columnName, cellText(row.getValue(referencedColumn)), { shouldDirty: true });
		closeOverlay("records.record-reference");
	};

	if (isLoadingTableCols || isLoadingTableData) {
		return (
			<div className="flex items-center justify-center h-full">
				<Spinner size="size-8" />
			</div>
		);
	}

	return (
		<div>
			<div className="sticky top-0 left-0 right-0 h-8 border-b border-border w-full flex items-center justify-between bg-background z-50">
				<div className="flex items-center h-full">
					<FilterPopup
						tableName={tableName}
						schemaName={schemaName}
						filters={filters}
						onApply={(next) => {
							setFilters(next);
							setPage(null);
						}}
						variant="sheet"
					/>
					<ReferencedTableSortPopup
						tableName={tableName}
						schemaName={schemaName}
						sorts={sorts}
						onApply={(next) => {
							setSorts(next);
							setPage(null);
						}}
					/>
				</div>

				<div className="flex items-center h-full">
					<Button
						variant="ghost"
						size="icon"
						className="border-l border-r-0 border-y-0 border-border rounded-none text-xs h-full aspect-square size-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
						onClick={handlePrevPage}
						disabled={!tableData?.meta?.hasPreviousPage}
					>
						<ArrowLeftIcon className="size-3" />
					</Button>

					<Button
						variant="ghost"
						size="icon"
						className="border-r border-l border-y-0 border-border rounded-none text-xs h-full aspect-square size-8 text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors"
						onClick={handleNextPage}
						disabled={!tableData?.meta?.hasNextPage}
					>
						<ArrowRightIcon className="size-3" />
					</Button>
				</div>
			</div>

			<Table>
				<TableHeader>
					{table.getHeaderGroups().map((headerGroup) => (
						<TableRow
							className="hover:bg-transparent text-xs sticky top-0 right-0 left-0 supports-backdrop-filter:backdrop-blur-sm"
							key={headerGroup.id}
						>
							{headerGroup.headers.map((header) => {
								return (
									<TableHead
										key={header.id}
										className="border-r border-border"
									>
										{header.isPlaceholder
											? null
											: flexRender(header.column.columnDef.header, header.getContext())}
									</TableHead>
								);
							})}
						</TableRow>
					))}
				</TableHeader>
				<TableBody>
					{table.getRowModel().rows?.length ? (
						table.getRowModel().rows.map((row) => (
							<TableRow
								key={row.id}
								className="text-xs cursor-pointer"
								onClick={() => handleSelectRow(row)}
							>
								{row.getVisibleCells().map((cell) => (
									<TableCell
										key={cell.id}
										className="border-r border-border"
									>
										{flexRender(cell.column.columnDef.cell, cell.getContext())}
									</TableCell>
								))}
							</TableRow>
						))
					) : (
						<TableRow>
							<TableCell
								className="h-24 text-center"
								colSpan={columns.length}
							>
								No results.
							</TableCell>
						</TableRow>
					)}
				</TableBody>
			</Table>
		</div>
	);
};
