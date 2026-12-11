import type { TableInfoSchemaType } from "@db-studio/shared/types";
import {
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
	CommandShortcut,
} from "@db-studio/ui/command";
import { Kbd } from "@db-studio/ui/kbd";
import { useNavigate } from "@tanstack/react-router";
import {
	Brain,
	ChevronLeft,
	Columns2,
	Copy,
	Database,
	Download,
	KeyRound,
	ListTree,
	MessageSquare,
	Moon,
	Pin,
	PinOff,
	Plus,
	RotateCw,
	Search,
	Settings,
	Sidebar,
	Sparkles,
	Sun,
	Table2,
	Upload,
} from "lucide-react";
import { askAssistant, draftQueryWithAssistant } from "@/features/ai-assistant";
import { openAddRecord } from "@/features/records";
import { useCopyTableSchema } from "@/features/table-builder";
import { useExportFile } from "@/features/tables";
import { useTablesList } from "@/hooks/use-tables-list";
import { useTheme } from "@/hooks/use-theme";
import { isMac } from "@/lib/platform";
import { sectionLink, tableLink, useEngineSections } from "@/lib/sections";
import { useOverlayStore } from "@/stores/overlay.store";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import { tableId } from "@/utils/table-id";
import {
	NO_TABLE_HINT,
	useCommandPaletteCapabilities,
} from "./use-command-palette-capabilities";
import { useCommandPaletteState } from "./use-command-palette-state";

export function CommandPalette() {
	const navigate = useNavigate();
	const { openOverlay } = useOverlayStore();

	const {
		sidebar: { mode: sidebarMode },
		setSidebarMode,
	} = usePersonalPreferencesStore();

	const { toggleTheme, isDark } = useTheme();
	const sections = useEngineSections();
	const { tablesList, isLoadingTablesList, errorTablesList } = useTablesList();
	const { exportFile, isExportingFile } = useExportFile();
	const { copyTableSchema, isCopyingSchema } = useCopyTableSchema();

	const {
		open,
		mode,
		inputValue,
		inputRef,
		handleOpenChange,
		handleAction,
		handleInputChange,
		handleKeyDown,
		switchToAllMode,
		switchToTablesMode,
	} = useCommandPaletteState();

	const {
		section,
		openTable,
		canCreateTable,
		canEditRecords,
		recordsHint,
		canEditSchema,
		schemaHint,
		hasSection,
	} = useCommandPaletteCapabilities();

	// The link sets the whole search, so the previous table's sort, filters and page don't leak in.
	const handleNavigateToTable = (table: TableInfoSchemaType) =>
		handleAction(() => navigate(tableLink(table)));

	const placeholder =
		mode === "all" ? "Search commands... (type > for tables)" : "Search tables...";

	return (
		<CommandDialog
			open={open}
			onOpenChange={handleOpenChange}
			className="sm:max-w-lg"
		>
			<div className="flex items-center border-b border-input px-2 gap-2 w-full">
				{mode === "tables" && (
					<button
						type="button"
						onClick={switchToAllMode}
						aria-label="Back to all commands"
						className="flex items-center gap-1.5 h-8! rounded-md bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 shrink-0"
					>
						<Table2 className="size-3.5" />
						<span>Tables</span>
						<ChevronLeft className="size-3 opacity-60" />
					</button>
				)}
				<CommandInput
					ref={inputRef}
					placeholder={placeholder}
					value={inputValue}
					onValueChange={handleInputChange}
					onKeyDown={handleKeyDown}
					className="border-0 px-0"
				/>
			</div>
			<CommandList>
				<CommandEmpty>
					{mode === "tables" ? "No tables found." : "No results found."}
				</CommandEmpty>

				{mode === "tables" && !isLoadingTablesList && !errorTablesList && tablesList && (
					<CommandGroup heading="Tables">
						{tablesList.length === 0 ? (
							<div className="py-6 text-center text-sm text-muted-foreground">
								No tables in database
							</div>
						) : (
							tablesList.map((table) => (
								<CommandItem
									key={tableId(table)}
									value={tableId(table)}
									onSelect={() => handleNavigateToTable(table)}
								>
									<Database className="mr-2 size-4 text-primary" />
									<div className="flex flex-1 items-center justify-between">
										<span className="font-medium">{table.tableName}</span>
										<span className="text-xs text-muted-foreground">
											{table.rowCountEstimated && "~"}
											{table.rowCount} {table.rowCount === 1 ? "row" : "rows"}
										</span>
									</div>
								</CommandItem>
							))
						)}
					</CommandGroup>
				)}
				{mode === "tables" && isLoadingTablesList && (
					<div className="py-6 text-center text-sm text-muted-foreground">
						Loading tables...
					</div>
				)}
				{mode === "tables" && errorTablesList && (
					<div className="py-6 text-center text-sm text-muted-foreground">
						Failed to load tables.
					</div>
				)}

				{mode === "all" && (
					<>
						{hasSection("table") && (
							<>
								<CommandGroup heading="Quick Access">
									<CommandItem
										onSelect={switchToTablesMode}
										keywords={["tables", ">", "go to table"]}
										className="group"
									>
										<Search className="mr-2 size-4 text-primary" />
										<div className="flex flex-1 items-center justify-between">
											<div className="flex flex-col">
												<span>Search Tables</span>
												<span className="text-xs text-muted-foreground">
													Navigate to any table quickly
												</span>
											</div>
											<CommandShortcut>&gt;</CommandShortcut>
										</div>
									</CommandItem>
								</CommandGroup>

								<CommandSeparator />
							</>
						)}

						<CommandGroup heading="Go to">
							{sections.map((target) => (
								<CommandItem
									key={target.id}
									onSelect={() => handleAction(() => navigate(sectionLink(target, openTable)))}
									keywords={["go", "navigate", ...target.keywords]}
								>
									<target.icon className="mr-2 size-4" />
									<div className="flex flex-col">
										<span>Go to {target.label}</span>
										<span className="text-xs text-muted-foreground">{target.description}</span>
									</div>
								</CommandItem>
							))}
						</CommandGroup>

						<CommandSeparator />

						<CommandGroup heading="AI Assistant">
							<CommandItem
								onSelect={() => handleAction(() => openOverlay("chat.assistant"))}
								keywords={["ai", "assistant", "chat", "help"]}
							>
								<MessageSquare className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Chat with AI Assistant</span>
									<span className="text-xs text-muted-foreground">
										Ask questions about your database
									</span>
								</div>
							</CommandItem>
							<CommandItem
								onSelect={() => handleAction(draftQueryWithAssistant)}
								keywords={["ai", "generate", "sql", "query", "write"]}
							>
								<Sparkles className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Generate SQL with AI</span>
									<span className="text-xs text-muted-foreground">
										Create queries using natural language
									</span>
								</div>
							</CommandItem>
							{hasSection("schema") && (
								<CommandItem
									disabled={!openTable}
									onSelect={() => {
										if (!openTable) return;
										handleAction(() =>
											askAssistant(
												`Explain the schema of table "${openTable.tableName}": what each column stores and how it relates to other tables.`,
											),
										);
									}}
									keywords={["ai", "explain", "schema", "table", "understand"]}
								>
									<Brain className="mr-2 size-4" />
									<div className="flex flex-col">
										<span>Explain Table Schema</span>
										<span className="text-xs text-muted-foreground">
											{openTable
												? `Understand the structure of ${openTable?.tableName} with AI`
												: NO_TABLE_HINT}
										</span>
									</div>
								</CommandItem>
							)}
						</CommandGroup>

						<CommandSeparator />

						<CommandGroup heading="Database Actions">
							{canCreateTable && (
								<CommandItem
									onSelect={() =>
										handleAction(() => openOverlay("table-builder.create-table"))
									}
									keywords={["create", "new", "table"]}
								>
									<Plus className="mr-2 size-4" />
									<div className="flex flex-col">
										<span>Create New Table</span>
										<span className="text-xs text-muted-foreground">
											Design and create a new database table
										</span>
									</div>
								</CommandItem>
							)}
							{hasSection("browser") && (
								<CommandItem
									onSelect={() =>
										handleAction(() => {
											if (section?.id !== "browser") navigate({ to: "/browser" });

											openOverlay("redis-browser.create-key");
										})
									}
									keywords={["create", "new", "redis", "key"]}
								>
									<KeyRound className="mr-2 size-4" />
									<div className="flex flex-col">
										<span>Create Redis Key</span>
										<span className="text-xs text-muted-foreground">
											Add a new key to the selected database
										</span>
									</div>
								</CommandItem>
							)}
							{hasSection("table") && (
								<>
									<CommandItem
										disabled={!canEditRecords}
										onSelect={() => handleAction(() => openAddRecord())}
										keywords={["add", "new", "row", "record", "insert"]}
									>
										<Plus className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Add New Row</span>
											<span className="text-xs text-muted-foreground">
												{canEditRecords
													? `Insert a new record into ${openTable?.tableName}`
													: recordsHint}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={!canEditRecords}
										onSelect={() => handleAction(() => openOverlay("records.bulk-insert"))}
										keywords={["bulk", "insert", "import", "csv", "excel", "json"]}
									>
										<Upload className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Bulk Insert Records</span>
											<span className="text-xs text-muted-foreground">
												{canEditRecords
													? `Import many records into ${openTable?.tableName}`
													: recordsHint}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={!canEditSchema}
										onSelect={() => handleAction(() => openOverlay("schema.add-column"))}
										keywords={["add", "new", "column", "schema"]}
									>
										<Columns2 className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Add Column</span>
											<span className="text-xs text-muted-foreground">
												{canEditSchema
													? `Add a column to ${openTable?.tableName}`
													: schemaHint}
											</span>
										</div>
									</CommandItem>
									{hasSection("indexes") && (
										<CommandItem
											disabled={!openTable}
											onSelect={() => {
												if (!openTable) return;
												handleAction(() => {
													if (section?.id !== "indexes") {
														navigate(tableLink(openTable, "indexes"));
													}

													openOverlay("indexes.create-index");
												});
											}}
											keywords={["create", "add", "new", "index", "indexes"]}
										>
											<ListTree className="mr-2 size-4" />
											<div className="flex flex-col">
												<span>Create Index</span>
												<span className="text-xs text-muted-foreground">
													{openTable
														? `Create an index on ${openTable?.tableName}`
														: NO_TABLE_HINT}
												</span>
											</div>
										</CommandItem>
									)}
									<CommandItem
										disabled={!openTable || isExportingFile}
										onSelect={() => {
											if (!openTable) return;
											handleAction(() => exportFile({ ...openTable, format: "csv" }));
										}}
										keywords={["export", "download", "csv"]}
									>
										<Download className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Export Table as CSV</span>
											<span className="text-xs text-muted-foreground">
												{openTable
													? `Download ${openTable?.tableName} as a CSV file`
													: NO_TABLE_HINT}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={!openTable || isExportingFile}
										onSelect={() => {
											if (!openTable) return;
											handleAction(() => exportFile({ ...openTable, format: "json" }));
										}}
										keywords={["export", "download", "json"]}
									>
										<Download className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Export Table as JSON</span>
											<span className="text-xs text-muted-foreground">
												{openTable
													? `Download ${openTable?.tableName} as a JSON file`
													: NO_TABLE_HINT}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={!openTable || isCopyingSchema}
										onSelect={() => {
											if (!openTable) return;
											handleAction(() => {
												void copyTableSchema(openTable.tableName, openTable.schemaName);
											});
										}}
										keywords={["copy", "schema", "ddl", "clipboard"]}
									>
										<Copy className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Copy Table Schema</span>
											<span className="text-xs text-muted-foreground">
												{openTable
													? `Copy the schema of ${openTable?.tableName} to the clipboard`
													: NO_TABLE_HINT}
											</span>
										</div>
									</CommandItem>
								</>
							)}
							<CommandItem
								onSelect={() =>
									handleAction(() => {
										window.location.reload();
									})
								}
								keywords={["refresh", "reload", "restart"]}
							>
								<RotateCw className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Reload Application</span>
									<span className="text-xs text-muted-foreground">
										Reload all tables and data
									</span>
								</div>
							</CommandItem>
						</CommandGroup>

						<CommandSeparator />

						<CommandGroup heading="View & Settings">
							<CommandItem
								onSelect={() =>
									handleAction(() =>
										setSidebarMode(sidebarMode === "hidden" ? "peek" : "hidden"),
									)
								}
								keywords={["sidebar", "show", "hide", "toggle", "view"]}
							>
								<Sidebar className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>{sidebarMode === "hidden" ? "Show" : "Hide"} Sidebar</span>
									<span className="text-xs text-muted-foreground">
										Toggle sidebar visibility
									</span>
								</div>
							</CommandItem>
							<CommandItem
								onSelect={() =>
									handleAction(() =>
										setSidebarMode(sidebarMode === "pinned" ? "peek" : "pinned"),
									)
								}
								keywords={["sidebar", "pin", "unpin"]}
							>
								{sidebarMode === "pinned" ? (
									<PinOff className="mr-2 size-4" />
								) : (
									<Pin className="mr-2 size-4" />
								)}
								<div className="flex flex-col">
									<span>{sidebarMode === "pinned" ? "Unpin" : "Pin"} Sidebar</span>
									<span className="text-xs text-muted-foreground">
										Keep sidebar always visible
									</span>
								</div>
							</CommandItem>
							<CommandItem
								onSelect={() => handleAction(toggleTheme)}
								keywords={["theme", "dark", "light", "mode", "appearance"]}
							>
								{isDark ? <Sun className="mr-2 size-4" /> : <Moon className="mr-2 size-4" />}
								<div className="flex flex-col">
									<span>Switch to {isDark ? "Light" : "Dark"} Mode</span>
									<span className="text-xs text-muted-foreground">
										Toggle the application theme
									</span>
								</div>
							</CommandItem>
							<CommandItem
								onSelect={() => handleAction(() => openOverlay("settings.app"))}
								keywords={["settings", "preferences", "configure", "options"]}
							>
								<Settings className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Settings & Preferences</span>
									<span className="text-xs text-muted-foreground">
										Configure application settings
									</span>
								</div>
							</CommandItem>
						</CommandGroup>

						{hasSection("table") &&
							!isLoadingTablesList &&
							!errorTablesList &&
							tablesList &&
							tablesList.length > 0 && (
								<>
									<CommandSeparator />
									<CommandGroup heading="Recent Tables">
										{tablesList.slice(0, 5).map((table) => (
											<CommandItem
												key={tableId(table)}
												value={tableId(table)}
												keywords={["table", "recent", table.tableName]}
												onSelect={() => handleNavigateToTable(table)}
											>
												<Database className="mr-2 size-4" />
												<div className="flex flex-col">
													<span>{table.tableName}</span>
													<span className="text-xs text-muted-foreground">
														{table.rowCountEstimated && "~"}
														{table.rowCount} {table.rowCount === 1 ? "row" : "rows"}
													</span>
												</div>
											</CommandItem>
										))}
										{tablesList.length > 5 && (
											<CommandItem
												onSelect={switchToTablesMode}
												className="text-muted-foreground"
											>
												<span className="text-xs">
													+{tablesList.length - 5} more tables — press{" "}
													<Kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">
														&gt;
													</Kbd>{" "}
													to see all
												</span>
											</CommandItem>
										)}
									</CommandGroup>
								</>
							)}
					</>
				)}
			</CommandList>
			<div
				aria-hidden="true"
				className="flex items-center gap-3 border-t border-border px-3 py-2 text-[11px] text-muted-foreground"
			>
				<span className="flex items-center gap-1">
					<Kbd>↑</Kbd>
					<Kbd>↓</Kbd> to navigate
				</span>
				<span className="flex items-center gap-1">
					<Kbd>↵</Kbd> to select
				</span>
				<span className="flex items-center gap-1">
					<Kbd>esc</Kbd> to close
				</span>
				<span className="ml-auto flex items-center gap-1">
					<Kbd>{isMac ? "⌘" : "Ctrl"}</Kbd>
					<Kbd>K</Kbd> to toggle
				</span>
			</div>
		</CommandDialog>
	);
}
