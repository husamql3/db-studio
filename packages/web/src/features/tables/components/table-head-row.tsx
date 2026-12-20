import { Button } from "@db-studio/ui/button";
import { DataGridColumnResizer } from "@db-studio/ui/data-grid";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@db-studio/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@db-studio/ui/tooltip";
import { cn } from "@db-studio/ui/utils";
import {
	flexRender,
	type HeaderGroup,
	type SortDirection,
	type Table,
} from "@tanstack/react-table";
import type { Virtualizer } from "@tanstack/react-virtual";
import {
	ArrowDown,
	ArrowUp,
	ChevronDown,
	ChevronUp,
	Filter,
	Key,
	Link,
	Trash2,
	X,
} from "lucide-react";
import { useRef } from "react";
import { useSchemaLockReason } from "@/features/connections";
import { openDropColumn } from "@/features/schema";
import type { TableRecord } from "@/features/tables/table.types";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import { useGridUrl } from "../hooks/use-grid-url";
import { openGridFilter } from "../stores/grid-filter.store";
import { SELECT_COLUMN_ID } from "./table-selector";

interface TableHeadRowProps {
	columnVirtualizer: Virtualizer<HTMLDivElement, HTMLTableCellElement>;
	headerGroup: HeaderGroup<TableRecord>;
	virtualPaddingLeft: number | undefined;
	virtualPaddingRight: number | undefined;
	table: Table<TableRecord>;
}

export const TableHeadRow = ({
	columnVirtualizer,
	headerGroup,
	virtualPaddingLeft,
	virtualPaddingRight,
	table,
}: TableHeadRowProps) => {
	const engine = useDatabaseEngine();
	const schemaLock = useSchemaLockReason();

	const { setSort } = useGridUrl();
	// The column whose filter opens once its header menu has closed.
	const filterColumn = useRef<string | null>(null);

	const virtualColumns = columnVirtualizer.getVirtualItems();
	const isAnyColumnResizing = table.getState().columnSizingInfo.isResizingColumn;

	const createSortHandler = (columnId: string) => (order: SortDirection | null) =>
		void setSort(order && { column: columnId, order });

	return (
		<>
			<tr
				key={headerGroup.id}
				className={cn(
					"flex w-fit bg-muted/40 border-b border-border items-center justify-between text-sm data-[state=open]:bg-accent/40 [&_svg]:size-4",
					isAnyColumnResizing && "pointer-events-none",
				)}
			>
				{virtualPaddingLeft ? (
					<th style={{ display: "flex", width: virtualPaddingLeft }} />
				) : null}
				{virtualColumns.map((virtualColumn) => {
					const header = headerGroup.headers[virtualColumn.index];

					const { isPrimaryKey, isForeignKey, dataTypeLabel } =
						header.column.columnDef.meta?.column ?? {};

					return (
						<th
							key={header.id}
							className="h-full flex z-100! relative"
							style={{
								display: "flex",
								width: header.getSize(),
							}}
						>
							<div
								{...{
									className: cn(
										"relative w-full h-full flex items-center justify-between gap-2 text-sm hover:bg-accent/20 data-[state=open]:bg-accent/40 [&_svg]:size-4",
										"border-r border-border",
										header.column.getCanSort() ? "cursor-pointer select-none" : "",
									),
								}}
							>
								{header.column.id === SELECT_COLUMN_ID ? (
									flexRender(header.column.columnDef.header, header.getContext())
								) : (
									<>
										<DropdownMenu>
											<DropdownMenuTrigger asChild>
												<Button
													variant="outline"
													className="relative border-none w-full h-full bg-transparent! rounded-none justify-between"
												>
													<div className="flex items-center gap-1">
														{isPrimaryKey && (
															<Tooltip>
																<TooltipTrigger asChild>
																	<span className="inline-flex">
																		<Key
																			size={20}
																			className="text-primary"
																		/>
																	</span>
																</TooltipTrigger>
																<TooltipContent className="text-[10px]">
																	primary key
																</TooltipContent>
															</Tooltip>
														)}
														{isForeignKey && (
															<Tooltip>
																<TooltipTrigger asChild>
																	<span className="inline-flex">
																		<Link
																			size={20}
																			className="text-primary"
																		/>
																	</span>
																</TooltipTrigger>
																<TooltipContent className="text-[10px]">
																	foreign key
																</TooltipContent>
															</Tooltip>
														)}
														{flexRender(header.column.columnDef.header, header.getContext())}
													</div>

													<div className="flex items-center gap-1">
														{dataTypeLabel && (
															<span className="text-xs leading-none text-muted-foreground">
																{dataTypeLabel}
															</span>
														)}

														<span className="text-xs leading-none text-muted-foreground">
															{{
																asc: <ChevronDown />,
																desc: <ChevronUp />,
															}[header.column.getIsSorted() as "asc" | "desc"] ?? null}
														</span>
													</div>
												</Button>
											</DropdownMenuTrigger>
											<DropdownMenuContent
												className="w-44"
												align="start"
												onCloseAutoFocus={(event) => {
													if (filterColumn.current === null) return;
													// Focus returning to the header would close the popup at once.
													event.preventDefault();
													openGridFilter(filterColumn.current);
													filterColumn.current = null;
												}}
											>
												{engine?.filterSort !== false && (
													<>
														<DropdownMenuGroup>
															<DropdownMenuItem
																onClick={() => createSortHandler(header.column.id)("asc")}
															>
																<ArrowUp />
																Sort ascending
															</DropdownMenuItem>

															<DropdownMenuItem
																onClick={() => createSortHandler(header.column.id)("desc")}
															>
																<ArrowDown />
																Sort descending
															</DropdownMenuItem>

															{header.column.getIsSorted() && (
																<DropdownMenuItem
																	onClick={() => createSortHandler(header.column.id)(null)}
																>
																	<X />
																	Remove sort
																</DropdownMenuItem>
															)}

															<DropdownMenuItem
																onClick={() => (filterColumn.current = header.column.id)}
															>
																<Filter />
																Filter by {header.column.id}
															</DropdownMenuItem>
														</DropdownMenuGroup>
														<DropdownMenuSeparator />
													</>
												)}
												<DropdownMenuItem
													variant="destructive"
													disabled={Boolean(schemaLock)}
													title={schemaLock}
													onClick={() => openDropColumn(header.column.id)}
												>
													<Trash2 />
													Delete column
												</DropdownMenuItem>
											</DropdownMenuContent>
										</DropdownMenu>

										{header.column.getCanResize() && (
											<DataGridColumnResizer
												header={header}
												table={table}
												label={header.column.id}
											/>
										)}
									</>
								)}
							</div>
						</th>
					);
				})}
				{virtualPaddingRight ? (
					<th style={{ display: "flex", width: virtualPaddingRight }} />
				) : null}
			</tr>
		</>
	);
};
