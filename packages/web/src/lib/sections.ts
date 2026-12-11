import type { DatabaseEngine, FilterType } from "@db-studio/shared/types";
import { useLocation, useParams, useSearch } from "@tanstack/react-router";
import {
	Braces,
	Columns3Cog,
	FolderKey,
	ListTree,
	type LucideIcon,
	ScrollText,
	SquareTerminal,
	Table2,
	Workflow,
} from "lucide-react";
import { z } from "zod";
import { useDatabaseEngine } from "@/hooks/use-database-engine";
import type { TableRef } from "@/utils/table-id";

type Section = {
	id: string;
	/** Shown in the nav rail and the command palette's "Go to" list. */
	label: string;
	/** What the command palette says the section is for. */
	description: string;
	/** More words the command palette finds it by. */
	keywords: readonly string[];
	icon: LucideIcon;
	/** `data` is the key list on key-value engines and the table list elsewhere. */
	sidebar: "data" | "queries" | "routines" | null;
	/**
	 * The route parameter of its detail route, `/<id>/$<param>`. Views of a table keep it when
	 * switching between them.
	 */
	idParam: "table" | "queryId" | null;
	appliesTo: (engine: DatabaseEngine) => boolean;
};

export const isKeyValue = (engine: DatabaseEngine) => engine.dataModel === "key-value";

/** Every app section, in nav rail order. The first one an engine has is its home. */
export const SECTIONS = [
	{
		id: "browser",
		label: "Key Browser",
		description: "Browse keys across logical databases",
		keywords: ["keys"],
		icon: FolderKey,
		sidebar: "data",
		idParam: null,
		appliesTo: isKeyValue,
	},
	{
		id: "table",
		label: "Tables",
		description: "Browse and edit a table's rows",
		keywords: ["home", "rows", "data"],
		icon: Table2,
		sidebar: "data",
		idParam: "table",
		appliesTo: (engine) => !isKeyValue(engine),
	},
	{
		id: "runner",
		label: "Query Runner",
		description: "Write and execute queries",
		keywords: ["sql", "editor"],
		icon: SquareTerminal,
		sidebar: "queries",
		idParam: "queryId",
		appliesTo: () => true,
	},
	{
		id: "schema",
		label: "Schema",
		description: "View and change a table's columns",
		keywords: ["columns"],
		icon: Columns3Cog,
		sidebar: "data",
		idParam: "table",
		appliesTo: (engine) => !isKeyValue(engine),
	},
	{
		id: "indexes",
		label: "Indexes",
		description: "View and create a table's indexes",
		keywords: ["index"],
		icon: ListTree,
		sidebar: "data",
		idParam: "table",
		appliesTo: (engine) => Boolean(engine.indexes),
	},
	{
		id: "routines",
		label: "Routines",
		description: "Browse stored procedures and functions",
		keywords: ["procedures", "functions"],
		icon: Braces,
		sidebar: "routines",
		idParam: null,
		appliesTo: (engine) => engine.routines,
	},
	{
		id: "logs",
		label: "Logs",
		description: "Read the database server's log",
		keywords: ["server"],
		icon: ScrollText,
		sidebar: "data",
		idParam: null,
		appliesTo: (engine) => engine.serverLogs,
	},
	{
		id: "visualizer",
		label: "Visualizer",
		description: "See the tables and how they relate",
		keywords: ["diagram", "relations", "erd"],
		icon: Workflow,
		sidebar: null,
		idParam: null,
		appliesTo: (engine) => !isKeyValue(engine),
	},
] as const satisfies readonly Section[];

type AppSection = (typeof SECTIONS)[number];

export type SectionId = AppSection["id"];

/** The sections that show one table, `/<id>/$table`. */
export type TableView = Extract<AppSection, { idParam: "table" }>["id"];

export const hasSection = (engine: DatabaseEngine | undefined, id: SectionId) =>
	Boolean(engine && SECTIONS.find((section) => section.id === id)?.appliesTo(engine));

/** The section a pathname is in; `/` belongs to the table section. */
export const sectionOf = (pathname: string): AppSection | undefined => {
	const segment = pathname.split("/")[1] || "table";

	return SECTIONS.find((section) => section.id === segment);
};

export const useSection = () =>
	sectionOf(useLocation({ select: (location) => location.pathname }));

/** The sections the open database has, in nav rail order. */
export const useEngineSections = () => {
	const engine = useDatabaseEngine();

	return engine ? SECTIONS.filter((section) => section.appliesTo(engine)) : [];
};

export const homePath = (engine: DatabaseEngine | undefined) =>
	`/${(engine && SECTIONS.find((section) => section.appliesTo(engine))?.id) || "table"}` as const;

/**
 * The search of the table views: the table's schema, so same-named tables in two schemas stay
 * apart. The grid's own keys (sort, filters, page) are nuqs's; navigation keeps them anyway.
 */
export const tableSearch = z.object({ tableSchema: z.string().optional().catch(undefined) });

/** The main grid's own search keys, which `useGridUrl` reads. */
export const GRID_URL_KEYS = {
	SORT: "sort",
	ORDER: "order",
	CURSOR: "cursor",
	DIRECTION: "dir",
	LIMIT: "limit",
	FILTERS: "filters",
} as const;

/** A link to `table` in `view`, for `<Link>` and `navigate()`, optionally filtering the grid. */
export const tableLink = (
	{ tableName, schemaName }: TableRef,
	view: TableView = "table",
	filters?: FilterType[],
) => ({
	to: `/${view}/$table` as const,
	params: { table: tableName },
	search: { tableSchema: schemaName, [GRID_URL_KEYS.FILTERS]: filters },
});

/**
 * The table the URL shows, for components outside its screen; the screen gets it from its route.
 * The schema is read through the router, not nuqs: nuqs does not see router navigations, so a
 * mounted component would keep the previous table's schema.
 */
export const useOpenTable = (): TableRef | undefined => {
	const tableName = useParams({ strict: false, select: (params) => params.table });
	const schemaName = useSearch({ strict: false, select: (search) => search.tableSchema });

	return tableName === undefined ? undefined : { tableName, schemaName };
};

/**
 * Whether the URL shows `table`. A URL without a schema (an old link, or the table builder's
 * link to the table it created) shows the same-named table of any schema.
 */
export const useIsOpenTable = ({ tableName, schemaName }: TableRef) => {
	const open = useOpenTable();

	return (
		open?.tableName === tableName &&
		(open.schemaName === undefined || open.schemaName === schemaName)
	);
};

/** A section's link. A table view keeps the open table, so switching views keeps the selection. */
export const sectionLink = (section: AppSection, openTable: TableRef | undefined) =>
	section.idParam === "table" && openTable
		? tableLink(openTable, section.id)
		: { to: `/${section.id}` as const };

/** The table view a table link from `section` opens: the one it is in, else the grid. */
export const tableViewOf = (section: AppSection | undefined): TableView =>
	section?.idParam === "table" ? section.id : "table";
