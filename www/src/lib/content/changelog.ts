export type ChangelogEntry = {
	text: string;
	/** GitHub usernames to credit. */
	usernames?: string[];
};

export type ChangelogItem = {
	version: string;
	date: string;
	title: string;
	tags?: string[];
	image?: string;
	features?: ChangelogEntry[];
	improvements?: ChangelogEntry[];
	bugsFixed?: ChangelogEntry[];
};

/** A release's sections, in the order the changelog page, its Markdown and the GitHub release notes print them. */
export const CHANGELOG_GROUPS = [
	{ key: "features", label: "Features", dot: "bg-emerald-400" },
	{ key: "improvements", label: "Improvements", dot: "bg-brand-light" },
	{ key: "bugsFixed", label: "Fixes", dot: "bg-amber-400" },
] as const satisfies { key: keyof ChangelogItem; label: string; dot: string }[];

/** Newest first; the first entry is the version the release workflow publishes (see changelog.test.ts). */
export const changelog: ChangelogItem[] = [
	{
		version: "2.6.0",
		date: "2026-12-31",
		title: "Signed macOS app and steadier connections",
		features: [
			{
				text: "The macOS app is signed and notarized, and updates itself",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "The sample database opens and resets on Windows",
				usernames: ["husamql3"],
			},
			{
				text: "One unreadable MySQL table no longer hides the whole table list",
				usernames: ["husamql3"],
			},
			{
				text: "SQLite queries and imports with a mistake explain what to fix",
				usernames: ["husamql3"],
			},
			{
				text: "A MySQL or SQL Server connection that drops is reported as unreachable",
				usernames: ["husamql3"],
			},
			{
				text: "Browser autofill no longer causes errors in the table grid",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.5.0",
		date: "2026-12-20",
		title: "Easier connections and a sample database",
		features: [
			{
				text: "Run an example query in an empty database without replacing your draft",
				usernames: ["husamql3"],
			},
			{
				text: "Start with a sample database by running db-studio --sample",
				usernames: ["husamql3"],
			},
			{
				text: "The Connect page offers the databases it finds on this machine",
				usernames: ["husamql3"],
			},
			{
				text: "Retry a startup URL that failed from the Connect page",
				usernames: ["husamql3"],
			},
			{
				text: "Retry with SSL when a server refuses a plain connection",
				usernames: ["husamql3"],
			},
			{
				text: "Reopen the table you left off on when you come back to a connection",
				usernames: ["husamql3"],
			},
			{
				text: "Send a prefilled bug report when db-studio itself fails",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "A database opens on its first table with rows when you have no last-used table",
				usernames: ["husamql3"],
			},
			{
				text: "See elapsed time while a slow database connects",
				usernames: ["husamql3"],
			},
			{
				text: "A failed connection says what to check next, including startup timeouts, Redis and SQL Server errors",
				usernames: ["husamql3"],
			},
			{
				text: "Oracle privilege refusals and an unreadable PostgreSQL log are explained",
				usernames: ["husamql3"],
			},
			{
				text: "A slow connection test no longer blocks your other connections, and you can cancel it",
				usernames: ["husamql3"],
			},
			{
				text: "Large schemas load their columns without running out of connections",
				usernames: ["husamql3"],
			},
			{
				text: "Live mode recounts the sidebar's tables every 10 seconds instead of every second",
				usernames: ["husamql3"],
			},
			{
				text: "Retry when the sidebar cannot load the tables",
				usernames: ["husamql3"],
			},
			{
				text: "The grid redraws only the cells and rows that change",
				usernames: ["husamql3"],
			},
			{
				text: "The foreign key builder offers only the actions your database supports",
				usernames: ["husamql3"],
			},
			{
				text: "--status names where the database URL came from",
				usernames: ["husamql3"],
			},
			{
				text: "Error messages never include passwords or tokens from your connection URL",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Cmd/Ctrl+S saves the cell you are editing along with your other changes",
				usernames: ["husamql3"],
			},
			{
				text: "--status checks the URL syntax, and a URL without a protocol gets a hint on how to fix it",
				usernames: ["husamql3"],
			},
			{
				text: "Passwords containing #, ? or / work as typed",
				usernames: ["husamql3"],
			},
			{
				text: "Servers with self-signed certificates connect with sslmode=require",
				usernames: ["husamql3"],
			},
			{
				text: "A port that is already taken is reported instead of the server exiting after Ready",
				usernames: ["husamql3"],
			},
			{
				text: "The project's .env DATABASE_URL takes precedence over the shell again",
				usernames: ["husamql3"],
			},
			{
				text: "Typing into a focused cell replaces its text instead of dropping the first key",
				usernames: ["husamql3"],
			},
			{
				text: "Cmd/Ctrl+S keeps a timestamp picked while its picker is open",
				usernames: ["husamql3"],
			},
			{
				text: "Copy, Ctrl+C, row details and the foreign-key preview show values exactly as the grid does",
				usernames: ["husamql3"],
			},
			{
				text: "A pasted spreadsheet row ending in an empty cell imports that cell as NULL",
				usernames: ["husamql3"],
			},
			{
				text: "The record form keeps a JSON string a string and edits bytea columns as text",
				usernames: ["husamql3"],
			},
			{
				text: "A column whose name has a dot works like any other column",
				usernames: ["husamql3"],
			},
			{
				text: "Updates and deletes match rows only on their key, including Redis keys and MongoDB _id",
				usernames: ["husamql3"],
			},
			{
				text: "Redis keeps the expiry of a fractional TTL, and Overwrite after a conflict writes only the conflicting key",
				usernames: ["husamql3"],
			},
			{
				text: "MongoDB reports a failed bulk insert, adds documents whose _id is 0, and honours the connect timeout",
				usernames: ["husamql3"],
			},
			{
				text: "A mistake in your SQL, filter or sort answers with a clear error instead of a server error",
				usernames: ["husamql3"],
			},
			{
				text: "A PostgreSQL script in the query runner shows its last statement's result",
				usernames: ["husamql3"],
			},
			{
				text: "Foreign keys with several columns show correctly on PostgreSQL, MySQL and SQL Server",
				usernames: ["husamql3"],
			},
			{
				text: "Table definitions are correct on PostgreSQL, SQL Server and CockroachDB",
				usernames: ["husamql3"],
			},
			{
				text: "Oracle finds rows by RAW keys, names the record a bulk insert fails on, and force-deletes self-referencing tables",
				usernames: ["husamql3"],
			},
			{
				text: "SQLite serial keys auto-increment",
				usernames: ["husamql3"],
			},
			{
				text: "The AI assistant can send while its quota loads, keeps Stop usable, and shows the quota only when it applies",
				usernames: ["husamql3"],
			},
			{
				text: "Generate UUID works on plain-HTTP network addresses",
				usernames: ["husamql3"],
			},
			{
				text: "The light theme gives native controls a light color scheme",
				usernames: ["husamql3"],
			},
			{
				text: "Deleting a referenced row from row details offers a force delete",
				usernames: ["husamql3"],
			},
			{
				text: "The drop column and Redis delete dialogs stay open until the action succeeds",
				usernames: ["husamql3"],
			},
			{
				text: "Deleting a query folder keeps its favorites, and unfavoriting a query says so",
				usernames: ["husamql3"],
			},
			{
				text: "Sidebar searches and the schema dropdown survive opening a table or query",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.4.0",
		date: "2026-12-19",
		title: "A quieter menu bar on Linux",
		improvements: [
			{
				text: "The desktop app on Linux hides its menu bar until you press Alt",
				usernames: ["TurkishTM"],
			},
		],
	},
	{
		version: "2.3.0",
		date: "2026-12-10",
		title: "Smoother first run, a stronger query runner and routines",
		features: [
			{
				text: "Browse and run stored procedures and functions on PostgreSQL, MySQL, SQL Server and Oracle",
				usernames: ["justmahmoud31"],
			},
			{
				text: "Open a seeded sample SQLite database in one click, with a short guide and a reset button",
				usernames: ["husamql3"],
			},
			{
				text: "Connect with structured fields, engine templates, TLS options and a file picker, or paste a .env or Prisma URL",
				usernames: ["husamql3"],
			},
			{
				text: "The query runner autocompletes your schema, runs the highlighted selection, exports CSV or JSON and keeps a query history",
				usernames: ["husamql3"],
			},
			{
				text: "Run AI code blocks straight in the query runner while the chat stays open beside it",
				usernames: ["husamql3"],
			},
			{
				text: "Cmd+K searches every table and switches connections and databases",
				usernames: ["husamql3"],
			},
			{
				text: "New table filters: is null, is not null, contains and does not contain, plus filtering by a column or a cell's value",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "The first table opens right after you connect",
				usernames: ["husamql3"],
			},
			{
				text: "Table filters stay visible and easy to recover",
				usernames: ["husamql3"],
			},
			{
				text: "Staged cell edits are clearer and harder to lose",
				usernames: ["husamql3"],
			},
			{
				text: "Read-only connections and tables without a primary key block edits up front",
				usernames: ["husamql3"],
			},
			{
				text: "Keyboard navigation in the grid, Cmd/Ctrl+B to toggle the sidebar and Cmd/Ctrl+J to focus AI",
				usernames: ["husamql3"],
			},
			{
				text: "Type or paste ISO dates in date pickers",
				usernames: ["husamql3"],
			},
			{
				text: "The CLI reads .env.local and opens your browser automatically",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Failed connections explain why they failed",
				usernames: ["husamql3"],
			},
			{
				text: "An unreachable DATABASE_URL at startup opens the connect page instead of exiting",
				usernames: ["husamql3"],
			},
			{
				text: "The app recovers after the server or database goes down",
				usernames: ["husamql3"],
			},
			{
				text: "The desktop app keeps your settings between restarts",
				usernames: ["husamql3"],
			},
			{
				text: "SQL mistakes in the query runner show as query errors instead of server errors",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.2.1",
		date: "2026-11-04",
		title: "Faster Linux launch",
		bugsFixed: [
			{
				text: "The Linux AppImage opens faster",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.2.0",
		date: "2026-11-03",
		title: "MongoDB document cards and connection fixes",
		improvements: [
			{
				text: "Browse MongoDB documents in individual cards with collapsible fields and editor colors",
				usernames: ["a7medayman6", "husamql3"],
			},
			{
				text: "Updated the desktop app and CLI dependencies",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Writes refused by a read-only connection now show clear guidance",
				usernames: ["husamql3"],
			},
			{
				text: "Your home directory is removed from error reports, including encoded Windows paths",
				usernames: ["husamql3"],
			},
			{
				text: "MongoDB databases with views now list their collections correctly",
				usernames: ["husamql3"],
			},
			{
				text: "Unreachable SQL Server connections now show a connection error",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.1.0",
		date: "2026-10-30",
		title: "Spreadsheet-style editing",
		features: [
			{
				text: "Select a range of cells, copy it with headers, and paste cells from a spreadsheet",
				usernames: ["husamql3"],
			},
			{
				text: "Review unsaved cell edits, revert a single cell, and undo with Cmd/Ctrl+Z",
				usernames: ["husamql3"],
			},
			{
				text: "Set a cell to NULL, empty text or its column default as explicit choices",
				usernames: ["husamql3"],
			},
			{
				text: "Copy a row as JSON or as a SQL INSERT, and duplicate it from the row menu",
				usernames: ["husamql3"],
			},
			{
				text: "Mark a saved connection read-only so the database refuses any write",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Saving a value PostgreSQL cannot read as the column's type now shows a clear error",
				usernames: ["husamql3"],
			},
			{
				text: "Opening a MySQL table that no longer exists now says so instead of a server error",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.0.1",
		date: "2026-10-29",
		title: "Every database. One studio",
		improvements: [
			{
				text: "The website and docs now use our new slogan: Every database. One studio",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "2.0.0",
		date: "2026-10-29",
		title: "Desktop app and a new website",
		features: [
			{
				text: "db-studio is now a desktop app for macOS, Windows and Linux, sharing saved connections with the CLI",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "The website has a new design",
				usernames: ["husamql3"],
			},
			{
				text: "Menus, dialogs, tooltips and tabs open with smoother motion and consistent corners, and respect reduced motion",
				usernames: ["husamql3"],
			},
			{
				text: "The visualizer uses the full width without the tables sidebar",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "A query result too large to send now shows a clear error asking you to add a LIMIT",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.24.1",
		date: "2026-10-28",
		title: "Safer record and column edits",
		bugsFixed: [
			{
				text: "A failed record or column edit no longer saves part of the change, and SQLite column edits keep UNIQUE, CHECK and other column rules",
				usernames: ["husamql3"],
			},
			{
				text: "Sorting a PostgreSQL table by several columns or by a column with empty values no longer skips rows",
				usernames: ["husamql3"],
			},
			{
				text: "Force deleting a row also removes rows that reach it through a second foreign key",
				usernames: ["husamql3"],
			},
			{
				text: "Unsaved grid edits stay with their own table, including rows whose keys look alike",
				usernames: ["husamql3"],
			},
			{
				text: "CSV import handles multiline values and quoted empty rows",
				usernames: ["husamql3"],
			},
			{
				text: "SQLite tables with comments in their definition open again",
				usernames: ["husamql3"],
			},
			{
				text: "Including the database schema in AI chat sends only table and column details, never row values",
				usernames: ["husamql3"],
			},
			{
				text: "Your own AI API key raises the request limit only for the provider it belongs to",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.24.0",
		date: "2026-10-27",
		title: "One connection per browser tab",
		features: [
			{
				text: "Each browser tab keeps its own database connection, so opening another connection in a new tab no longer switches your other tabs",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "SQL Server logins without server-wide permissions can open their databases and list their tables again",
				usernames: ["ahmedmohamedneom"],
			},
		],
	},
	{
		version: "1.23.0",
		date: "2026-10-25",
		title: "A password for network access",
		tags: ["Security"],
		features: [
			{
				text: "When db-studio listens on your network or runs in Docker, the browser asks for a password; set it with DB_STUDIO_PASSWORD or use the one printed at startup",
			},
		],
		bugsFixed: [
			{
				text: "Table filters and sorting no longer let crafted column names run SQL",
				usernames: ["SecFathy"],
			},
			{
				text: "Other websites can no longer make your browser send requests to db-studio",
				usernames: ["SecFathy"],
			},
		],
	},
	{
		version: "1.22.1",
		date: "2026-10-25",
		title: "Passwords with special characters",
		bugsFixed: [
			{
				text: "MySQL, MariaDB and SQL Server connections now accept usernames, passwords and database names with special characters such as @, ; or =",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.22.0",
		date: "2026-10-23",
		title: "Docker Compose and a tidier sidebar",
		features: [
			{
				text: "Run db-studio with Docker Compose; the image now reports its health",
				usernames: ["yousifsabah0"],
			},
		],
		improvements: [
			{
				text: "Sidebar row counts update while Live mode is on",
			},
			{
				text: "The sidebar hides the schema prefix when one schema is selected, and truncates long table names",
			},
		],
		bugsFixed: [
			{
				text: "PostgreSQL permission errors now say the role lacks a privilege instead of showing a server error",
			},
		],
	},
	{
		version: "1.21.0",
		date: "2026-10-23",
		title: "Docker support and safer network access",
		tags: ["Breaking change"],
		features: [
			{
				text: "Build and run db-studio in Docker, with saved connections kept between runs",
				usernames: ["yousifsabah0"],
			},
		],
		improvements: [
			{
				text: "Network access now requires ALLOWED_HOSTS alongside HOST; list the hostname or IP you use to connect",
				usernames: ["yousifsabah0"],
			},
		],
	},
	{
		version: "1.20.1",
		date: "2026-10-22",
		title: "Clearer errors for bad data, missing tables and missing builds",
		bugsFixed: [
			{
				text: "Saving a PostgreSQL row that breaks a foreign key, unique or NOT NULL rule now shows the database's reason instead of a server error",
				usernames: ["husamql3"],
			},
			{
				text: "Opening a SQLite table that no longer exists now says the table does not exist instead of showing a server error",
				usernames: ["husamql3"],
			},
			{
				text: "Running db-studio from a source checkout without a web build now explains how to build it instead of failing",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.20.0",
		date: "2026-10-20",
		title: "Connect and switch databases from the app",
		features: [
			{
				text: "Start db-studio without a database URL and connect from the new Connect page by pasting one; a URL that fails to connect leaves the current connection open",
				usernames: ["husamql3"],
			},
			{
				text: "Saved connections: every database you open is remembered, and you can filter, rename, color and delete them from the Connect page",
				usernames: ["husamql3"],
			},
			{
				text: "Switch connections from the sidebar footer, which now shows the current connection and database",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "db-studio now accepts requests only from this machine; set HOST to reach it from another machine or a container",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.19.0",
		date: "2026-10-19",
		title: "A navigation rail",
		improvements: [
			{
				text: "A slim navigation rail on the left replaces the top header: switch tabs, toggle the sidebar, change the theme, and open settings or the AI assistant from one place",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.18.0",
		date: "2026-10-17",
		title: "Edit columns from the sidebar and a faster app",
		features: [
			{
				text: "Edit a table's column names and types from the sidebar's Edit table sheet; only changed columns are saved, and a failed edit stays in the form to fix and retry",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Faster startup and reloads: the query editor, AI assistant, spreadsheet export, and telemetry load only when first used, and the browser caches the app between visits",
				usernames: ["husamql3"],
			},
			{
				text: "Smoother scrolling and paging in the table grid: only visible rows render, cell editors mount on first edit, and the next page starts loading when you hover its button",
				usernames: ["husamql3"],
			},
			{
				text: "Large PostgreSQL, MySQL, and SQL Server tables list and open faster by using row estimates instead of full counts",
				usernames: ["husamql3"],
			},
			{
				text: "Polished the sidebar resizer, scrollbars, and column menu, which now reorders live while you drag",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed Escape on one grid cell discarding unsaved edits in other cells",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed PostgreSQL connections timing out on serverless databases waking from idle and on distant regions",
				usernames: ["husamql3"],
			},
			{
				text: "Opening a PostgreSQL table that no longer exists now shows a clear not-found error instead of a server error",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed db-studio taking up to 30 seconds to exit after Ctrl+C",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.17.0",
		date: "2026-10-11",
		title: "Manage table indexes",
		features: [
			{
				text: "View and manage indexes in a dedicated tab for PostgreSQL, MySQL, SQL Server, SQLite/libSQL, DuckDB, Oracle, and MongoDB",
				usernames: ["husamql3"],
			},
			{
				text: "Create indexes with ordered columns and a unique option, choose a PostgreSQL index method, or enter nested MongoDB field paths; drop indexes with confirmation while primary keys and constraint-backed indexes stay protected",
				usernames: ["husamql3"],
			},
			{
				text: "Inspect index columns, uniqueness, methods, and definitions, including expression and filtered indexes, plus MongoDB sparse and TTL badges",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.16.2",
		date: "2026-10-11",
		title: "Query editor typing fix",
		bugsFixed: [
			{
				text: "Fixed the query editor losing focus and resetting to the placeholder on every keystroke, which made it impossible to type a query",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.16.1",
		date: "2026-10-10",
		title: "Query editor and PostgreSQL table list fixes",
		improvements: [
			{
				text: "API errors now include a request ID, so a reported problem can be matched to its server log line and error report",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed the query editor throwing an error on the first keystroke because its background worker failed to load",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed the PostgreSQL table list failing to load on databases with many tables",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.16.0",
		date: "2026-10-08",
		title: "Oracle, DuckDB, ClickHouse, libSQL, and more",
		features: [
			{
				text: "Connect to Oracle with oracle:// URLs through the Thin driver, no Instant Client needed: browse, edit, and query your own tables with exact numeric keys",
				usernames: ["husamql3"],
			},
			{
				text: "Open DuckDB files to browse and edit records, manage schemas, run SQL, and use Live mode",
				usernames: ["husamql3"],
			},
			{
				text: "Browse, sort, filter, export, insert into, and query ClickHouse over HTTP or TLS; grid edits and deletes are disabled because ClickHouse sorting keys are not unique",
				usernames: ["husamql3"],
			},
			{
				text: "Open remote libSQL and Turso databases with libsql:// URLs and an authToken, alongside local SQLite files",
				usernames: ["husamql3"],
			},
			{
				text: "Connect to MariaDB, CockroachDB, and TiDB with mariadb://, cockroachdb://, and tidb:// URLs",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Tables with a composite primary key can be created on PostgreSQL and SQLite, and editing a row now matches on every key column",
				usernames: ["husamql3"],
			},
			{
				text: "The SQLite query runner now accepts one statement per request and returns a clear error for multi-statement and transaction-control SQL",
				usernames: ["husamql3"],
			},
			{
				text: "The website's logo slider shows the newly supported databases",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed deletes on tables with a composite primary key removing every row that shared the first key column; these deletes are now refused until whole keys can be addressed",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed record updates sent with only part of a composite key rewriting every matching row",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed the app opening the first database instead of the connected one on PostgreSQL",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed CSV and JSON bulk inserts failing on boolean columns in SQLite",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed PostgreSQL tables without a primary key skipping or repeating rows when paging through sorted data",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed MariaDB JSON columns showing as plain text",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.15.0",
		date: "2026-10-05",
		title: "Live mode for MySQL, SQL Server and SQLite",
		features: [
			{
				text: "Live mode now works on MySQL, SQL Server, and SQLite, not just PostgreSQL: the grid refreshes every second and highlights rows and cells that changed",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Removed the website's admin dashboard along with its sign-in, analytics API, and charting dependency",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed SQL Server tables without a sort returning rows in storage order instead of primary-key order, which let rows shift between refreshes",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed MySQL paging repeating or skipping rows when sorting by a column with duplicate values",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed number cells keeping their old value after the table refreshed, on every database; unsaved edits are still preserved",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.14.2",
		date: "2026-09-26",
		title: "Leaner test suite and an up-to-date roadmap",
		improvements: [
			{
				text: "Removed unit tests that could not catch real bugs, keeping the ones that pin down SQL building, error mapping, data parsing, and credential redaction",
				usernames: ["husamql3"],
			},
			{
				text: "Added the website's admin authentication tests to the project-wide test run; they had never been running",
				usernames: ["husamql3"],
			},
			{
				text: "Brought the roadmap up to date with shipped features, including the JSON cell editor, column preferences, bring-your-own AI keys, the command palette, and Live mode",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.14.1",
		date: "2026-09-23",
		title: "A real JSON editor and a quicker row details sheet",
		features: [
			{
				text: "Replaced the JSON cell's plain textarea with a code editor: line numbers, syntax highlighting, folding, and inline errors that block saving invalid JSON",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Row details now opens on a single click and the cell editor on a double click, with the sheet no longer dimming or blocking the grid behind it",
				usernames: ["husamql3"],
			},
			{
				text: "Updated production dependencies: @tanstack/ai (0.54→0.55), @tanstack/ai-client (0.31.1→0.32.1), @tanstack/ai-gemini (0.29.4→0.30), @tanstack/ai-react (0.24.1→0.27), @tanstack/react-router (1.170.35→1.170.38), @tanstack/react-start (1.168.52→1.168.56), dotenv (17.4.2→18)",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed saving an unedited JSON cell marking it as a pending change",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed the Save and Cancel buttons in the JSON cell editor doing nothing",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed Enter and Escape in the grid committing or discarding JSON cells other than the one being edited",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed a single click on a selected cell opening the cell editor and the row details sheet at the same time",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed the row details close button overlapping the row navigation arrows",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.14.0",
		date: "2026-09-21",
		title: "Live mode, row details, and a command palette",
		features: [
			{
				text: "Added Live mode for PostgreSQL: the table refreshes every second and highlights inserted rows and changed cells, pausing automatically while you edit",
				usernames: ["marwan562", "husamql3"],
			},
			{
				text: "Added an editable row details sheet with keyboard navigation between rows and a confirmation before unsaved edits are discarded",
				usernames: ["marwan562", "husamql3"],
			},
			{
				text: "Added a command palette for jumping to tables, running actions, and opening the assistant",
				usernames: ["marwan562", "husamql3"],
			},
			{
				text: "Added per-table column preferences so you can hide and reorder columns, saved across sessions",
				usernames: ["marwan562", "husamql3"],
			},
			{
				text: "Added table renaming across PostgreSQL, MySQL, SQL Server, SQLite, and MongoDB",
				usernames: ["marwan562", "husamql3"],
			},
		],
		improvements: [
			{
				text: "Blurred the sticky table headers so rows stay legible as they scroll underneath",
				usernames: ["marwan562", "husamql3"],
			},
			{
				text: "Enforced server coverage thresholds in CI",
				usernames: ["marwan562"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed PostgreSQL tables outside the public schema listing in the sidebar but failing to open, export, or show their columns",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed edits to a record with a composite primary key updating every row that shared the first key column",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed renaming a PostgreSQL table applying to a same-named table in another schema",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed editing a Redis key's name writing to the old key instead of renaming it",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed MongoDB record updates failing mid-write when the immutable _id field was edited",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed binary columns crashing the record editor when they already held a value",
				usernames: ["husamql3"],
			},
			{
				text: "Fixed Edit Table navigation not returning to the data view",
				usernames: ["marwan562"],
			},
		],
	},
	{
		version: "1.13.1",
		date: "2026-09-18",
		title: "CLI accuracy and safer startup errors",
		improvements: [
			{
				text: "Refreshed TanStack, Vite, and Vitest, and tightened the build, typecheck, and task graph setup",
				usernames: ["marwan562", "husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed CLI help and status listing only MySQL and PostgreSQL instead of all six supported databases",
				usernames: ["marwan562"],
			},
			{
				text: "Stopped startup errors from leaking connection URLs containing commas or parentheses, such as MongoDB replica set URIs",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.13.0",
		date: "2026-09-07",
		title: "Anonymous usage and reliability analytics",
		features: [
			{
				text: "Added opt-out anonymous analytics covering feature usage, database engine, performance, and sanitized errors, with a toggle in Settings — queries, schemas, names, and values are never collected",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Replaced raw error console output with structured logs that record the operation and error type without leaking connection details",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.12.0",
		date: "2026-09-06",
		title: "Bring your own AI provider",
		features: [
			{
				text: "Added Gemini, OpenAI, Anthropic, Grok, and OpenRouter to the AI assistant, with a model picker and bring-your-own-key support",
				usernames: ["Mahmoudgalalz"],
			},
			{
				text: "Added Generate with AI, Optimize with AI, and Suggest fix actions to the query runner",
				usernames: ["Mahmoudgalalz"],
			},
			{
				text: "Added a Settings panel for the AI provider, key, and schema sharing, plus editor tab size, font size, and word wrap",
				usernames: ["Mahmoudgalalz"],
			},
		],
		improvements: [
			{
				text: "Gave personal API keys their own rate-limit bucket and blocked forwarding them over plain HTTP",
				usernames: ["husamql3"],
			},
			{
				text: "Kept the assistant working when a response stream fails or table metadata is only partly readable",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fixed non-Gemini providers defaulting to a Gemini model, dropped query runner prompts, and stale indentation in the JSON cell editor",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.11.0",
		date: "2026-09-05",
		title: "Light mode and local development improvements",
		features: [
			{
				text: "Added Light, Dark, and System theme options with theme-aware colors across the application",
				usernames: ["marwan562"],
			},
		],
		improvements: [
			{
				text: "Made number, date, boolean, and enum table cell controls transparent for consistent styling across light and dark themes",
				usernames: ["husamql3"],
			},
			{
				text: "Removed the browser-native increment and decrement controls from numeric table cells",
				usernames: ["husamql3"],
			},
			{
				text: "Made the pre-commit hook resolve Bun across macOS, Linux, and Windows and added type checking",
				usernames: ["marwan562"],
			},
			{
				text: "Expanded the contributor guide with environment setup, Portless development, database initialization, and testing workflows",
				usernames: ["marwan562"],
			},
		],
		bugsFixed: [
			{
				text: "Allowed local development origins and preserved custom Portless ports when connecting the web app to the API",
				usernames: ["marwan562"],
			},
		],
	},
	{
		version: "1.10.1",
		date: "2026-09-04",
		title: "Fix scrolling in column type dropdowns",
		bugsFixed: [
			{
				text: "Fixed column type dropdowns not scrolling with a mouse wheel or trackpad inside table, add-column, and edit-column overlays",
				usernames: ["marwan562"],
			},
		],
	},
	{
		version: "1.10.0",
		date: "2026-08-28",
		title: "Support Redis key browsing",
		features: [
			{
				text: "Added Redis support with a dedicated key browser for strings, hashes, lists, sets, sorted sets, and streams, including a redis-cli style query runner",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.9.7",
		date: "2026-08-15",
		title: "Relicense to Apache 2.0",
		improvements: [
			{
				text: "Relicensed DB Studio from BSL-1.1 to the Apache License 2.0",
			},
			{
				text: "Fixed the release workflow failing when a merge to main doesn't bump the package version — npm publish is now skipped if the version is already published",
			},
		],
	},
	{
		version: "1.9.6",
		date: "2026-07-07",
		title: "Fix SPA/API namespace collision and dependency updates",
		bugsFixed: [
			{
				text: "Fix browser refresh on client routes returning 400 — API now lives under /api prefix so the SPA owns the root namespace",
			},
		],
		improvements: [
			{
				text: "Updated production dependencies: @tanstack/ai (0.38→0.39.1), @tanstack/ai-gemini (0.18→0.19), @tanstack/react-router (1.170.16→1.170.17), @tanstack/react-start (1.168.26→1.168.27)",
			},
			{
				text: "Updated dev dependencies: portless (0.13→0.15), vite (8.0.12→8.1.3), @vitejs/plugin-react (4→6)",
			},
		],
	},
	{
		version: "1.9.5",
		date: "2026-07-02",
		title: "Fix npm package URLs in README",
		bugsFixed: [
			{
				text: "Fixed the npm package URLs and license badge repository in the published README",
			},
		],
	},
	{
		version: "1.9.4",
		date: "2026-07-02",
		title: "Dependency updates and README fix",
		improvements: [
			{
				text: "Updated production dependencies: @tanstack/ai (0.16→0.38), @tanstack/ai-react (0.8→0.16), @tanstack/react-router (1.170.2→1.170.16), @tanstack/react-start (1.168.3→1.168.26), commander (14→15), three (0.184→0.185)",
			},
			{
				text: "Updated dev dependencies (6 packages)",
			},
		],
		bugsFixed: [
			{
				text: "Fixed license badge in README pointing to wrong repository",
			},
		],
	},
	{
		version: "1.9.3",
		date: "2026-05-16",
		title: "Fix the database connection error",
		features: [
			{
				text: "Fix the database connection error",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.9.1",
		date: "2026-05-09",
		title: "Integrated PostHog analytics and Sentry error tracking",
		features: [
			{
				text: "Integrated PostHog analytics and Sentry error tracking for enhanced monitoring and error visibility",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.9.0",
		date: "2026-05-03",
		title:
			"Turn the current frontend package into a feature-first web app with extractable UI primitives, stable data/client boundaries, and a future desktop host path",
		features: [
			{
				text: "Turn the current frontend package into a feature-first web app with extractable UI primitives, stable data/client boundaries, and a future desktop host path",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.8.0",
		date: "2026-05-03",
		title:
			"Refactored database operation layer with new adapter-based architecture for better multi-database support",
		features: [
			{
				text: "Refactored database operation layer with new adapter-based architecture for better multi-database support",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.7.12",
		date: "2026-04-30",
		title:
			"Improved spacing in the table tab layout with enhanced bottom padding for better visual definition and separation",
		features: [
			{
				text: "Improved spacing in the table tab layout with enhanced bottom padding for better visual definition and separation",
				usernames: ["MohmedAref31"],
			},
		],
	},
	{
		version: "1.7.11",
		date: "2026-04-28",
		title: "Add hover copy button for table cells to copy the cell value",
		features: [
			{
				text: "Add hover copy button for table cells",
				usernames: ["MohmedAref31"],
			},
		],
	},
	{
		version: "1.7.10",
		date: "2026-04-26",
		title:
			"Reorganized MongoDB database access layer into modular components for improved maintainability and clarity of database operations",
		improvements: [
			{
				text: "Reorganized MongoDB database access layer into modular components for improved maintainability and clarity of database operations",
				usernames: ["Youssef-joe"],
			},
		],
	},
	{
		version: "1.7.9",
		date: "2026-04-25",
		title:
			"Foreign key columns now support an interactive drawer to browse related table data",
		features: [
			{
				text: "New drawer component for improved data visualization",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Fix the rate limit logic in the chat sidebar",
				usernames: ["amrable"],
			},
			{
				text: "Hide the drawer if there is no data to display",
				usernames: ["Amirosagan"],
			},
		],
	},
	{
		version: "1.7.5",
		date: "2026-04-24",
		title: "Revive chat sidebar and align with local dev",
		features: [
			{
				text: "Revived chat sidebar and is now scoped to the selected database",
				usernames: ["amrable"],
			},
		],
		bugsFixed: [
			{
				text: "Fix custom server port configuration not working",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.7.4",
		date: "2026-04-23",
		title: "Table sidebar now displays schema names for better organization",
		features: [
			{
				text: "Added schema dropdown to the table sidebar for better organization",
				usernames: ["Amirosagan"],
			},
		],
		improvements: [
			{
				text: "Display database connection errors in frontend root route",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.7.0",
		date: "2026-04-12",
		title: "Support MSSQL and MongoDB databases",
		features: [
			{
				text: "Added Microsoft SQL Server (MSSQL) database support",
				usernames: ["Amirosagan"],
			},
			{
				text: "Added MongoDB database support",
				usernames: ["Youssef-joe"],
			},
		],
		improvements: [
			{
				text: "Improved API base URL detection to dynamically adapt to runtime environment, with fallback support for default configurations",
				usernames: ["xaaksw"],
			},
		],
		bugsFixed: [
			{
				text: "Enhanced GitHub Actions workflows with concurrency controls to prevent overlapping automated pull request creation jobs",
				usernames: ["xaaksw"],
			},
			{
				text: "Fixed table cell display to properly handle and render non-primitive object values",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.5.1",
		date: "2026-04-08",
		title: "Schema tab column editing",
		features: [
			{
				text: "Added schema tab column management with support for adding, editing, renaming, and dropping columns directly from the table structure view",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Updated the table actions flow so the Edit table menu item opens the schema editor for the selected table",
				usernames: ["husamql3"],
			},
			{
				text: "Added a report a bug button to the header to create a new GitHub issue",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.4.0",
		date: "2026-03-02",
		title: "Support MySQL database",
		features: [
			{
				text: "Added MySQL database support alongside PostgreSQL",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [
			{
				text: "Improved database connection error detection and messaging",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.3.33",
		date: "2026-02-20",
		title: "Add table actions menu",
		features: [
			{
				text: "Add table menu with delete table feature (with support for foreign key constraints) and copy table schema feature, export table data feature (CSV, JSON, Excel)",
				usernames: ["husamql3"],
			},
			{
				text: "Add bulk insert records feature by CSV, JSON, or Excel files in the table tab",
				usernames: ["Youssef-joe"],
			},
		],
		bugsFixed: [
			{
				text: "Improved database initialization and selection flow",
				usernames: ["husamql3"],
			},
			{
				text: "Fix retriving the row count of the tables",
				usernames: ["husamql3"],
			},
		],
		improvements: [
			{
				text: "Improved error message for unsupported database types",
				usernames: ["husamql3"],
			},
			{
				text: "Added the init-db script to initialize the database for local development",
				usernames: ["Youssef-joe"],
			},
			{
				text: "Added confirmation dialog for delete record feature in the table tab",
				usernames: ["husamql3"],
			},
			{
				text: "Added tooltip for the primary key and foreign key columns in the table tab",
				usernames: ["husamql3"],
			},
			{
				text: "Added preset row count options to the table footer",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.2.21",
		date: "2026-01-27",
		title: "",
		features: [
			{
				text: "Add delete column feature in the table tab",
				usernames: ["husamql3"],
			},
			{
				text: "Add export table data to CSV or Excel files feature in the table tab",
				usernames: ["Zeyad-F16"],
			},
		],
		bugsFixed: [],
		improvements: [
			{
				text: "Used turbo to run and build the project",
				usernames: ["husamql3"],
			},
			{
				text: "Implemented shared package to share code between the packages",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.2.6",
		date: "2026-01-13",
		title: "Implement the AI chat assistant",
		features: [
			{
				text: "Added AI chat assistant that helps users ask natural language questions about their data",
				usernames: ["husamql3"],
			},
			{
				text: "Uses the user's database schema as context for more accurate and relevant responses; limited to 5 messages per day",
				usernames: ["husamql3"],
			},
		],
		bugsFixed: [],
		improvements: [],
	},
	{
		version: "1.1.4",
		date: "2026-01-11",
		title: "Support multiple databases from same host",
		features: [
			{
				text: "Allow users to add the database server link and switch between multiple databases on the same host",
				usernames: ["Amirosagan"],
			},
		],
		improvements: [
			{
				text: "Improved date/time input handling and timestamp field UI for better accuracy",
				usernames: ["saraanbih"],
			},
		],
		bugsFixed: [
			{
				text: "Fix the bug where displaying the Add Table sheet was not working",
				usernames: ["husamql3"],
			},
			{
				text: "Fix the copy button in the landing page CodeBlockTabs component",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.1.0",
		date: "2026-01-07",
		title: "Implement the runner tab",
		features: [
			{
				text: "New SQL query runner with Monaco editor featuring PostgreSQL syntax highlighting, autocomplete, and code snippets",
				usernames: ["husamql3"],
			},
			{
				text: "Query execution with results displayed in both table and JSON formats, including execution time and row count",
				usernames: ["husamql3"],
			},
			{
				text: "Query management with save, favorite, and format features, plus keyboard shortcuts for quick access",
				usernames: ["husamql3"],
			},
		],
	},
	{
		version: "1.0.0",
		date: "2025-12-29",
		title: "Initial Release",
	},
];
