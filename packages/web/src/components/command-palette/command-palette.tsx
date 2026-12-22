import { DATABASE_ENGINES } from "@db-studio/shared/types";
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
	Cable,
	Check,
	ChevronLeft,
	Columns2,
	Database,
	ExternalLink,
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
	Settings2,
	Sidebar,
	Sparkles,
	Sun,
	Table2,
	Upload,
} from "lucide-react";
import type { KeyboardEvent } from "react";
import { ASSISTANT_SHORTCUT_LABEL } from "@/features/ai-assistant";
import {
	duplicateNameHints,
	openConnectionInNewTab,
	useConnect,
	useConnections,
} from "@/features/connections";
import { openAddRecord, openBulkInsert } from "@/features/records";
import { NO_TABLE_HINT, useTableActions } from "@/features/tables";
import { useActiveConnection, useDatabaseEngine } from "@/hooks/use-database-engine";
import { useDatabasesList } from "@/hooks/use-databases-list";
import { SIDEBAR_SHORTCUT, useSidebar } from "@/hooks/use-sidebar";
import { useTablesList } from "@/hooks/use-tables-list";
import { useTheme } from "@/hooks/use-theme";
import {
	hasSection,
	homePath,
	type SectionId,
	sectionLink,
	tableLink,
	useEngineSections,
	useOpenTable,
	useSection,
} from "@/lib/sections";
import {
	askAssistant,
	draftQueryWithAssistant,
	openAssistant,
} from "@/stores/assistant-request.store";
import { useDatabaseStore } from "@/stores/database.store";
import { useOverlayStore } from "@/stores/overlay.store";
import { usePersonalPreferencesStore } from "@/stores/personal-preferences.store";
import { isMac } from "@/utils/platform";
import type { TableRef } from "@/utils/table-id";
import { CommandPaletteTables, queryStartsTableWord } from "./command-palette-tables";
import { useCommandPaletteCapabilities } from "./use-command-palette-capabilities";
import { useCommandPaletteState } from "./use-command-palette-state";

export function CommandPalette() {
	const navigate = useNavigate();
	const { openOverlay } = useOverlayStore();

	const {
		sidebar: { mode: savedSidebarMode },
		toggleSidebarPin,
	} = usePersonalPreferencesStore();

	const { mode: sidebarMode, toggle: toggleSidebar } = useSidebar();

	const { toggleTheme, isDark } = useTheme();
	const sections = useEngineSections();
	const { tablesList, isLoadingTablesList, errorTablesList } = useTablesList();
	const { connections } = useConnections();
	const active = useActiveConnection();
	const { connectSaved } = useConnect();
	const connectionHints = duplicateNameHints(connections);
	const { databases } = useDatabasesList();
	const { selectedDatabase, setSelectedDatabase } = useDatabaseStore();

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

	const section = useSection();
	const openTable = useOpenTable();
	const engine = useDatabaseEngine();

	const { canCreateTable, addRecordReason, addColumnReason, createIndexReason } =
		useCommandPaletteCapabilities();

	const tableActions = useTableActions(openTable);

	// The link sets the whole search, so the previous table's sort, filters and page don't leak in.
	const handleNavigateToTable = (table: TableRef) =>
		handleAction(() => navigate(tableLink(table)));

	/** A sheet its screen mounts: go to that screen (the open table's), then open the sheet. */
	const openOnScreen = (id: SectionId, open: () => void) => {
		const screen = sections.find((target) => target.id === id);

		if (!screen) return;
		handleAction(() => {
			if (section?.id !== id) void navigate(sectionLink(screen, openTable));
			open();
		});
	};

	const tables = tablesList ?? [];

	const tablesFirst =
		hasSection(engine, "table") &&
		tables.some((table) => queryStartsTableWord(table, inputValue));

	const tableItems = (
		<CommandPaletteTables
			tables={tables}
			mode={mode}
			search={inputValue}
			onSelect={handleNavigateToTable}
			onShowAll={switchToTablesMode}
		/>
	);

	// Cmd/Ctrl+Enter on a saved connection opens it in a new tab; cmdk skips its own Enter then.
	const handlePaletteKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
		if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
			const connectionId = e.currentTarget
				.closest("[cmdk-root]")
				?.querySelector<HTMLElement>('[cmdk-item][data-selected="true"]')
				?.dataset.connectionId;

			if (connectionId) {
				e.preventDefault();
				handleAction(() => openConnectionInNewTab(connectionId));

				return;
			}
		}

		handleKeyDown(e);
	};

	const placeholder =
		mode === "all"
			? "Search commands and tables... (type > for tables only)"
			: "Search tables...";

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
					onKeyDown={handlePaletteKeyDown}
					className="border-0 px-0"
				/>
			</div>
			<CommandList>
				<CommandEmpty>
					{mode === "tables" ? "No tables found." : "No results found."}
				</CommandEmpty>

				{mode === "tables" &&
					!isLoadingTablesList &&
					!errorTablesList &&
					tablesList &&
					(tablesList.length === 0 ? (
						<div className="py-6 text-center text-sm text-muted-foreground">
							No tables in database
						</div>
					) : (
						tableItems
					))}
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
						{tablesFirst && tableItems}

						{hasSection(engine, "table") && (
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

						<CommandGroup heading="Connections & Databases">
							<CommandItem
								onSelect={() => handleAction(() => navigate({ to: "/connect" }))}
								keywords={["connections", "connect", "saved", "manage", "new", "add"]}
							>
								<Settings2 className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Manage Connections</span>
									<span className="text-xs text-muted-foreground">
										Add, rename, or remove saved connections
									</span>
								</div>
							</CommandItem>
							{connections.map((connection) => {
								const isActive = connection.id === active?.id;
								const hint = connectionHints.get(connection.id);

								return (
									<CommandItem
										key={connection.id}
										value={`switch-connection ${connection.id}`}
										data-connection-id={connection.id}
										keywords={[
											"switch",
											"connection",
											connection.name,
											connection.maskedUrl,
											DATABASE_ENGINES[connection.dbType].label,
										]}
										onSelect={() =>
											handleAction(() => {
												if (!isActive) void connectSaved(connection);
											})
										}
										className="group/connection"
									>
										<Cable className="mr-2 size-4" />
										<div className="flex min-w-0 flex-1 flex-col">
											<span className="truncate">Switch to {connection.name}</span>
											<span className="truncate text-xs text-muted-foreground">
												{DATABASE_ENGINES[connection.dbType].label}
												{hint && <span className="font-mono"> · {hint}</span>}
											</span>
										</div>
										{isActive ? (
											<span className="flex items-center gap-1 text-xs text-muted-foreground">
												<Check className="size-3.5! text-emerald-500" />
												Current
											</span>
										) : (
											<button
												type="button"
												aria-label={`Open ${connection.name} in a new tab`}
												title={`Open in new tab (${isMac ? "⌘" : "Ctrl"}↵)`}
												onClick={(e) => {
													// The item itself switches this tab's connection.
													e.stopPropagation();
													handleAction(() => openConnectionInNewTab(connection.id));
												}}
												className="flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs text-muted-foreground opacity-0 hover:bg-muted hover:text-foreground group-data-[selected=true]/connection:opacity-100 focus-visible:opacity-100"
											>
												<ExternalLink className="size-3.5!" />
												New tab
											</button>
										)}
									</CommandItem>
								);
							})}
							{databases &&
								databases.length > 1 &&
								databases.map((database) => {
									const isCurrent = database.name === selectedDatabase;

									return (
										<CommandItem
											key={database.name}
											value={`switch-database ${database.name}`}
											keywords={["switch", "database", "db", database.name]}
											onSelect={() =>
												handleAction(() => {
													if (isCurrent) return;
													setSelectedDatabase(database.name);
													void navigate({ to: homePath(engine), search: {} });
												})
											}
										>
											<Database className="mr-2 size-4" />
											<div className="flex min-w-0 flex-1 flex-col">
												<span className="truncate">
													Switch database: <span className="font-mono">{database.name}</span>
												</span>
												<span className="text-xs text-muted-foreground">
													Browse another database on this connection
												</span>
											</div>
											{isCurrent && (
												<span className="flex items-center gap-1 text-xs text-muted-foreground">
													<Check className="size-3.5! text-emerald-500" />
													Current
												</span>
											)}
										</CommandItem>
									);
								})}
						</CommandGroup>

						<CommandSeparator />

						<CommandGroup heading="AI Assistant">
							<CommandItem
								onSelect={() => handleAction(openAssistant)}
								keywords={["ai", "assistant", "chat", "help"]}
							>
								<MessageSquare className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>Chat with AI Assistant</span>
									<span className="text-xs text-muted-foreground">
										Ask questions about your database
									</span>
								</div>
								<CommandShortcut>{ASSISTANT_SHORTCUT_LABEL}</CommandShortcut>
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
							{hasSection(engine, "schema") && (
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
							{hasSection(engine, "browser") && (
								<CommandItem
									onSelect={() =>
										openOnScreen("browser", () => openOverlay("redis-browser.create-key"))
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
							{hasSection(engine, "table") && (
								<>
									<CommandItem
										disabled={Boolean(addRecordReason)}
										onSelect={() => openOnScreen("table", () => openAddRecord())}
										keywords={["add", "new", "row", "record", "insert"]}
									>
										<Plus className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Add New Row</span>
											<span className="text-xs text-muted-foreground">
												{addRecordReason ?? `Insert a new record into ${openTable?.tableName}`}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={Boolean(addRecordReason)}
										onSelect={() => openOnScreen("table", () => openBulkInsert("auto"))}
										keywords={["bulk", "insert", "import", "csv", "excel", "json"]}
									>
										<Upload className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Bulk Insert Records</span>
											<span className="text-xs text-muted-foreground">
												{addRecordReason ?? `Import many records into ${openTable?.tableName}`}
											</span>
										</div>
									</CommandItem>
									<CommandItem
										disabled={Boolean(addColumnReason)}
										onSelect={() =>
											openOnScreen("schema", () => openOverlay("schema.add-column"))
										}
										keywords={["add", "new", "column", "schema"]}
									>
										<Columns2 className="mr-2 size-4" />
										<div className="flex flex-col">
											<span>Add Column</span>
											<span className="text-xs text-muted-foreground">
												{addColumnReason ?? `Add a column to ${openTable?.tableName}`}
											</span>
										</div>
									</CommandItem>
									{hasSection(engine, "indexes") && (
										<CommandItem
											disabled={Boolean(createIndexReason)}
											onSelect={() =>
												openOnScreen("indexes", () => openOverlay("indexes.create-index"))
											}
											keywords={["create", "add", "new", "index", "indexes"]}
										>
											<ListTree className="mr-2 size-4" />
											<div className="flex flex-col">
												<span>Create Index</span>
												<span className="text-xs text-muted-foreground">
													{createIndexReason ?? `Create an index on ${openTable?.tableName}`}
												</span>
											</div>
										</CommandItem>
									)}
									{tableActions.map((action) => (
										<CommandItem
											key={action.id}
											disabled={Boolean(action.disabledReason)}
											onSelect={() => handleAction(action.run)}
											keywords={action.keywords}
										>
											<action.icon className="mr-2 size-4" />
											<div className="flex flex-col">
												<span>{action.label}</span>
												<span className="text-xs text-muted-foreground">
													{action.disabledReason ?? action.description}
												</span>
											</div>
										</CommandItem>
									))}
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
								onSelect={() => handleAction(toggleSidebar)}
								keywords={["sidebar", "show", "hide", "toggle", "view"]}
							>
								<Sidebar className="mr-2 size-4" />
								<div className="flex flex-col">
									<span>{sidebarMode === "hidden" ? "Show" : "Hide"} Sidebar</span>
									<span className="text-xs text-muted-foreground">
										Toggle sidebar visibility
									</span>
								</div>
								<CommandShortcut>{SIDEBAR_SHORTCUT}</CommandShortcut>
							</CommandItem>
							<CommandItem
								onSelect={() => handleAction(toggleSidebarPin)}
								keywords={["sidebar", "pin", "unpin"]}
							>
								{savedSidebarMode === "pinned" ? (
									<PinOff className="mr-2 size-4" />
								) : (
									<Pin className="mr-2 size-4" />
								)}
								<div className="flex flex-col">
									<span>{savedSidebarMode === "pinned" ? "Unpin" : "Pin"} Sidebar</span>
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

						{hasSection(engine, "table") && !tablesFirst && tables.length > 0 && (
							<>
								<CommandSeparator />
								{tableItems}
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
