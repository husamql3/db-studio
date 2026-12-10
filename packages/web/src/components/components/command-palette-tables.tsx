import type { TableInfoSchemaType } from "@db-studio/shared/types";
import { CommandGroup, CommandItem } from "@db-studio/ui/command";
import { Kbd } from "@db-studio/ui/kbd";
import { Database } from "lucide-react";
import { useDatabaseStore } from "@/stores/database.store";
import { useRecentTablesStore } from "@/stores/recent-tables.store";
import { CONSTANTS } from "@/utils/constants";
import { tableId } from "@/utils/table-id";
import type { CommandPaletteMode } from "./use-command-palette-state";

/** Tables listed while the query is empty; typing searches every table. */
const QUICK_TABLES_LIMIT = 5;

/**
 * Whether the query starts a word of the table's `schema.name` (`contrib`, `hr.emp`, `audit`).
 * When it does, the tables lead the palette's results: cmdk 1.1 never reorders groups by score,
 * so a command listed above the tables would keep the selection and Enter would run it.
 */
export const queryStartsTableWord = (table: TableInfoSchemaType, query: string) => {
	const id = tableId(table).toLowerCase();
	const word = query.trim().toLowerCase();

	return (
		word !== "" && (id.startsWith(word) || id.includes(`.${word}`) || id.includes(`_${word}`))
	);
};

/**
 * The palette's tables: every table in `>` mode and while searching, so cmdk can match any of
 * them by name or `schema.name`; otherwise the recently opened ones (the first few until a
 * table has been opened).
 */
export const CommandPaletteTables = ({
	tables,
	mode,
	search,
	onSelect,
	onShowAll,
}: {
	tables: TableInfoSchemaType[];
	mode: CommandPaletteMode;
	search: string;
	onSelect: (table: TableInfoSchemaType) => void;
	onShowAll: () => void;
}) => {
	const { selectedDatabase } = useDatabaseStore();
	const { recentTables } = useRecentTablesStore();

	// Same rule as the sidebar: name the schema once the database has more than one.
	const showSchemaName = new Set(tables.map((table) => table.schemaName)).size > 1;

	const recent = (selectedDatabase ? (recentTables[selectedDatabase] ?? []) : []).flatMap(
		(id) => tables.filter((table) => tableId(table) === id),
	);

	const ranked = [...recent, ...tables.filter((table) => !recent.includes(table))];
	const listsAll = mode === "tables" || search.trim() !== "";

	const shown = listsAll
		? ranked
		: recent.length > 0
			? recent
			: ranked.slice(0, QUICK_TABLES_LIMIT);

	const hidden = tables.length - shown.length;

	return (
		<CommandGroup heading={!listsAll && recent.length > 0 ? "Recent Tables" : "Tables"}>
			{shown.map((table) => (
				<CommandItem
					key={tableId(table)}
					value={tableId(table)}
					onSelect={() => onSelect(table)}
				>
					<Database className="mr-2 size-4 text-primary" />
					<div className="flex flex-1 items-center justify-between">
						<span className="font-medium">
							{showSchemaName &&
								table.schemaName &&
								table.schemaName !== CONSTANTS.DEFAULT_SCHEMA && (
									<span className="text-muted-foreground">{table.schemaName}.</span>
								)}
							{table.tableName}
						</span>
						<span className="text-xs text-muted-foreground">
							{table.rowCountEstimated && "~"}
							{table.rowCount} {table.rowCount === 1 ? "row" : "rows"}
						</span>
					</div>
				</CommandItem>
			))}
			{hidden > 0 && (
				<CommandItem
					onSelect={onShowAll}
					className="text-muted-foreground"
				>
					<span className="text-xs">
						+{hidden} more tables — type to search, or press{" "}
						<Kbd className="rounded border bg-muted px-1 py-0.5 font-mono text-[10px]">
							&gt;
						</Kbd>{" "}
						to list all
					</span>
				</CommandItem>
			)}
		</CommandGroup>
	);
};
