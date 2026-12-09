import { Input } from "@db-studio/ui/input";
import { Kbd } from "@db-studio/ui/kbd";
import { ScrollArea } from "@db-studio/ui/scroll-area";
import { Spinner } from "@db-studio/ui/spinner";
import { cn } from "@db-studio/ui/utils";
import { ChevronRight, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { CopyButton } from "@/components/copy-button";
import { useTablesWithColumns } from "@/hooks/use-tables-with-columns";
import { tableId } from "@/utils/table-id";

const copyName = async (name: string) => {
	try {
		await navigator.clipboard.writeText(name);
	} catch {
		return;
	}

	toast.success(`Copied ${name}`);
};

/** Tables with their columns, for the query runner: expand a table, click a column to copy it. */
export const SidebarContentSchemaTree = () => {
	const [search, setSearch] = useState("");
	const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
	const { tables = [], isLoading, error } = useTablesWithColumns();
	const showSchemaName = new Set(tables.map((table) => table.schemaName)).size > 1;

	const visible = tables.filter((table) =>
		table.tableName.toLowerCase().includes(search.trim().toLowerCase()),
	);

	const toggle = (id: string) =>
		setExpanded((current) => {
			const next = new Set(current);

			if (!next.delete(id)) next.add(id);

			return next;
		});

	return (
		<>
			<div className="px-3 pb-3 pt-2">
				<div className="relative">
					<Search className="absolute left-2 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
					<Input
						variant="outline"
						placeholder="Search tables"
						value={search}
						onChange={(event) => setSearch(event.target.value)}
						className="h-8 rounded-sm pl-8"
					/>
				</div>
			</div>

			{/* Radix wraps the list in a `display: table` div that widens to the longest name. */}
			<ScrollArea className="flex-1 overflow-y-auto pb-3 block h-full w-full [&_[data-slot=scroll-area-viewport]>div]:block!">
				{isLoading ? (
					<div className="flex h-32 items-center justify-center">
						<Spinner size="size-6" />
					</div>
				) : error ? (
					<p className="px-4 py-6 text-center text-sm text-destructive">
						Failed to load tables
					</p>
				) : visible.length === 0 ? (
					<p className="px-4 py-6 text-center text-sm text-muted-foreground">
						{search ? "No tables found matching" : "No tables available"}
					</p>
				) : (
					<ul>
						{visible.map((table) => {
							const id = tableId(table);
							const isExpanded = expanded.has(id);

							return (
								<li key={id}>
									<div className="group flex items-center gap-1 pr-2 text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground">
										<button
											type="button"
											aria-expanded={isExpanded}
											onClick={() => toggle(id)}
											className="flex min-w-0 flex-1 items-center gap-1 py-1.5 pl-2 text-left focus:outline-none focus-visible:bg-sidebar-accent"
										>
											<ChevronRight
												className={cn(
													"size-3.5 shrink-0 transition-transform",
													isExpanded && "rotate-90",
												)}
											/>
											<span className="truncate">
												{showSchemaName && table.schemaName && (
													<span className="text-muted-foreground/60">{table.schemaName}.</span>
												)}
												{table.tableName}
											</span>
										</button>
										<CopyButton
											value={table.tableName}
											label={`Copy ${table.tableName}`}
											className="static translate-y-0 group-focus-within:opacity-100"
										/>
										<Kbd>{table.columns.length}</Kbd>
									</div>
									{isExpanded && (
										<ul>
											{table.columns.map((column) => (
												<li key={column.columnName}>
													<button
														type="button"
														title={`Copy ${column.columnName}`}
														onClick={() => copyName(column.columnName)}
														className="flex w-full items-center gap-2 py-1 pl-9 pr-2 text-left text-sm text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground focus:outline-none focus-visible:bg-sidebar-accent"
													>
														<span className="flex-1 truncate">{column.columnName}</span>
														<span className="shrink-0 text-xs text-muted-foreground">
															{column.dataTypeLabel}
														</span>
													</button>
												</li>
											))}
										</ul>
									)}
								</li>
							);
						})}
					</ul>
				)}
			</ScrollArea>
		</>
	);
};
