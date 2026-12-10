import { CheckIcon, CircleDashedIcon, CircleDotIcon } from "lucide-react";

/**
 * How each status shows on /roadmap and in its Markdown version. Static icons: a spinner says
 * "loading", not "being built".
 */
export const ROADMAP_STATUS = {
	completed: {
		label: "Completed",
		icon: CheckIcon,
		badgeClass: "bg-emerald-400/10 text-emerald-400 border-emerald-400/25",
		iconClass: "text-emerald-400",
		textClass: "text-foreground/85",
		checkbox: "x",
		note: "",
	},
	"in-progress": {
		label: "In Progress",
		icon: CircleDotIcon,
		badgeClass: "bg-brand/15 text-brand-light border-brand-light/25",
		iconClass: "text-brand-light",
		textClass: "text-foreground/85",
		checkbox: " ",
		note: " _(in progress)_",
	},
	planned: {
		label: "Planned",
		icon: CircleDashedIcon,
		badgeClass: "bg-amber-400/10 text-amber-400 border-amber-400/25",
		iconClass: "text-muted-foreground/60",
		textClass: "text-muted-foreground",
		checkbox: " ",
		note: "",
	},
};

export type RoadmapItemStatus = keyof typeof ROADMAP_STATUS;

export type RoadmapItemTask = {
	title: string;
	status: RoadmapItemStatus;
};

export type RoadmapItem = {
	title: string;
	items: RoadmapItemTask[];
};

/** A section is completed or planned when all its tasks are, and in progress otherwise. */
export const sectionStatus = ({ items }: RoadmapItem): RoadmapItemStatus => {
	if (items.every(({ status }) => status === "completed")) return "completed";

	if (items.every(({ status }) => status === "planned")) return "planned";

	return "in-progress";
};

export const roadmapItems: RoadmapItem[] = [
	{
		title: "Foundation",
		items: [
			{
				title: "Solid connection to PostgreSQL databases",
				status: "completed",
			},
			{
				title: "Easy browsing of tables with full details",
				status: "completed",
			},
			{ title: "Clear view of how tables are structured", status: "completed" },
			{ title: "Modern, spreadsheet-style interface", status: "completed" },
			{ title: "Fast filtering and sorting of data", status: "completed" },
			{
				title: "Simple way to create new tables and add rows",
				status: "completed",
			},
		],
	},
	{
		title: "Release & Distribution",
		items: [
			{
				title: "Develop CLI tool for running the db-studio app",
				status: "completed",
			},
			{ title: "Publish the tool on npm and release it", status: "completed" },
		],
	},
	{
		title: "Core Views & Tabs",
		items: [
			{
				title: "SQL editor with run button and results table",
				status: "completed",
			},
			{
				title: "Built-in AI helper for writing, explaining, and improving SQL",
				status: "completed",
			},
			{
				title:
					"Edit table columns directly from the schema tab, including add, rename, update, and drop actions",
				status: "completed",
			},
			{
				title: "Indexes section to view, add and remove indexes",
				status: "completed",
			},
			{
				title: "Schema visualizer: an ER diagram of every table and its foreign keys",
				status: "completed",
			},
			{
				title: "Generate join queries from relationships in the ER diagram",
				status: "planned",
			},
			{
				title: "Logs tab for reading database server logs",
				status: "completed",
			},
			{
				title: "Schema section for views, functions, triggers, and extensions",
				status: "planned",
			},
			{
				title: "Safe query mode with transaction preview, commit, and rollback",
				status: "planned",
			},
			{
				title: "Explain plan viewer for understanding query performance",
				status: "planned",
			},
			{
				title: "Save favorite queries and view recent query history",
				status: "completed",
			},
			{
				title: "Query workspace with saved files, snippets, variables, and database context",
				status: "planned",
			},
			{
				title: "Smart SQL editor with color coding, auto-complete, and formatting",
				status: "completed",
			},
			{
				title:
					"Command palette for jumping to tables, running actions, and opening the assistant",
				status: "completed",
			},
			{
				title: "Light, dark, and system themes",
				status: "completed",
			},
		],
	},
	{
		title: "Data Management Improvements",
		items: [
			{
				title: "Import many rows at once using CSV, JSON, or Excel files",
				status: "completed",
			},
			{
				title: "Browse, filter, sort, and select related records when adding a row",
				status: "completed",
			},
			{
				title: "Searchable dropdowns for related records",
				status: "planned",
			},
			{
				title: "Export table data and copy table structure as SQL",
				status: "completed",
			},
			{
				title: "Import and export complete database structures",
				status: "planned",
			},
			{
				title: "Better JSON editor inside cells with formatting and line numbers",
				status: "completed",
			},
			{
				title: "Edit multiple rows and save or discard pending cell changes together",
				status: "completed",
			},
			{
				title: "Clone records and preview pending changes before saving",
				status: "planned",
			},
			{
				title:
					"Advanced import/export pipelines with column mapping, type inference, invalid-row preview, and reusable presets",
				status: "planned",
			},
			{
				title: "Compare table data or query results and highlight differences",
				status: "planned",
			},
			{
				title: "Customize the grid: hide and reorder columns",
				status: "completed",
			},
			{
				title: "Color rules for highlighting grid cells and rows",
				status: "planned",
			},
			{
				title: "Editable row details sheet with keyboard navigation between rows",
				status: "completed",
			},
			{
				title: "Delete tables and records, with foreign key handling and confirmation",
				status: "completed",
			},
			{
				title: "Rename tables across all SQL databases and MongoDB",
				status: "completed",
			},
			{
				title:
					"Live mode for PostgreSQL that refreshes tables and highlights new and changed rows",
				status: "completed",
			},
			{
				title: "Live mode for MySQL, SQL Server, SQLite, DuckDB, and Oracle",
				status: "completed",
			},
			{
				title: "Live mode for MongoDB",
				status: "planned",
			},
		],
	},
	{
		title: "AI-Powered Features",
		items: [
			{
				title: "Turn plain English into accurate SQL using knowledge of your full database",
				status: "completed",
			},
			{
				title: "Explain any SQL query in simple, everyday English",
				status: "completed",
			},
			{
				title: "Support for adding personal AI provider credentials (OpenAI, Anthropic, etc.)",
				status: "completed",
			},
			{
				title:
					"Suggest faster ways to write queries, explain plans, and show how much quicker they’ll run",
				status: "in-progress",
			},
			{
				title: "Help design tables and suggest smart improvements to your database structure",
				status: "planned",
			},
			{
				title: "Ask questions about your data in normal English and get instant answers",
				status: "completed",
			},
			{
				title: "Spot errors in failed queries and suggest quick fixes",
				status: "completed",
			},
			{
				title: "Generate migration drafts from schema changes with human review",
				status: "planned",
			},
			{
				title: "AI chat sidebar scoped to the selected database",
				status: "completed",
			},
		],
	},
	{
		title: "Multi-Database Support",
		items: [
			{ title: "Add full support for PostgreSQL databases", status: "completed" },
			{ title: "Add full support for MySQL databases", status: "completed" },
			{
				title: "Add full support for SQL Server databases",
				status: "completed",
			},
			{
				title: "Add full support for MongoDB databases",
				status: "completed",
			},
			{ title: "Add full support for SQLite databases", status: "completed" },
			{
				title: "Add support for MariaDB, CockroachDB, and TiDB databases",
				status: "completed",
			},
			{
				title: "Add full support for Oracle databases",
				status: "completed",
			},
			{
				title: "Add support for Redis and Valkey key-value databases",
				status: "completed",
			},
			{
				title: "Add support for DuckDB analytics databases",
				status: "completed",
			},
			{
				title: "Add support for ClickHouse analytics databases",
				status: "completed",
			},
			{
				title: "Add support for libSQL, Turso, and Cloudflare D1 databases",
				status: "completed",
			},
			{
				title: "Add support for Elasticsearch and OpenSearch databases",
				status: "planned",
			},
			{
				title: "Easy switching between different database connections",
				status: "completed",
			},
		],
	},
	{
		title: "Platform Availability",
		items: [
			{
				title: "Native desktop apps for macOS, Windows, and Linux",
				status: "in-progress",
			},
		],
	},
	{
		title: "Database Operations",
		items: [
			{
				title:
					"Deep object explorer for views, functions, triggers, constraints, sequences, users, roles, and permissions",
				status: "planned",
			},
			{
				title:
					"Saved connections: connect from the Connect page, then filter, rename, color, delete, and switch between them",
				status: "completed",
			},
			{
				title: "SSH tunnels, SSL/TLS options, and connection templates",
				status: "planned",
			},
			{
				title: "Connection health checks with clear diagnostics and reconnect actions",
				status: "planned",
			},
			{
				title: "Schema drift detection between environments",
				status: "planned",
			},
		],
	},
	{
		title: "NoSQL Tools",
		items: [
			{
				title:
					"Redis and Valkey key browser with TTL, memory usage, and data structure viewers",
				status: "completed",
			},
			{
				title: "MongoDB collection schema inference, aggregation builder, and document diff",
				status: "planned",
			},
			{
				title:
					"Elasticsearch and OpenSearch index explorer, mappings viewer, and query builder",
				status: "planned",
			},
		],
	},
	{
		title: "Advanced Tools",
		items: [
			{
				title: "Drag-and-drop visual tool to build queries without writing SQL",
				status: "planned",
			},
			{
				title:
					"Migrations diff: compare two database structures and get a step-by-step migration script with risky changes flagged",
				status: "in-progress",
			},
			{
				title: "Prisma migrations view showing applied, pending, and failed migrations",
				status: "in-progress",
			},
			{
				title: "Turn query results into charts directly in the app",
				status: "planned",
			},
			{
				title: "Review schema changes before applying them to production databases",
				status: "planned",
			},
		],
	},
];
