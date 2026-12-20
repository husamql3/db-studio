import { FOREIGN_KEY_ACTIONS } from "./create-table.types.js";
import { DATABASE_TYPES, type DatabaseTypeSchema } from "./database.types.js";

type ForeignKeyAction = (typeof FOREIGN_KEY_ACTIONS)[number];

export type DataModel = "relational" | "document" | "key-value";

/** The query runner's editor language; `pgsql` is every SQL engine's, not PostgreSQL's alone. */
export type EditorLanguage = "pgsql" | "json" | "plaintext";

type EditorLanguageTraits = {
	/** Code fence tags whose blocks the runner runs; the chat assistant is asked for the first. */
	fences: readonly [string, ...string[]];
	/** The runner's text before anything is typed. */
	placeholder: string;
	/** Commands that destroy data, so they run only once the user types their name. */
	confirmCommands: readonly string[];
};

export const EDITOR_LANGUAGES: Record<EditorLanguage, EditorLanguageTraits> = {
	pgsql: {
		fences: [
			"sql",
			"pgsql",
			"postgres",
			"postgresql",
			"mysql",
			"tsql",
			"sqlite",
			"plsql",
			"duckdb",
			"clickhouse",
		],
		placeholder: "-- Your query here...\n",
		confirmCommands: [],
	},
	json: {
		fences: ["json"],
		// One operation of the payload MongoDB's runner reads (`mongoQuerySchema` on the server).
		placeholder: `{
  "collection": "your_collection",
  "operation": "find",
  "filter": {},
  "sort": { "_id": 1 },
  "limit": 50
}`,
		confirmCommands: [],
	},
	plaintext: {
		fences: ["redis"],
		placeholder: "PING",
		confirmCommands: ["FLUSHDB", "FLUSHALL"],
	},
};

interface DatabaseEngineBase {
	/** The engine's name wherever the app and the website show it. */
	label: string;
	/** URL schemes; the first is canonical. */
	protocols: Readonly<Record<string, ProtocolTraits>>;
	/** What a table holds: rows, documents, or keys (a key-value engine also has the key browser). */
	dataModel: DataModel;
	editorLanguage: EditorLanguage;
	/** A read-only example the runner can execute even without any tables. */
	exampleQuery: string;
	/** The grid offers Live mode, which polls the open page and highlights the rows that changed. */
	liveMode: boolean;
	/** The table and routine lists and the schema diagram offer a dropdown of their schemas. */
	schemaSelector: boolean;
	/** Grid edits can set a cell to its column default (`UPDATE … SET c = DEFAULT`). */
	cellDefault: boolean;
	/** Tables and columns can be created, renamed, altered and dropped; `false` refuses with 400. */
	schemaMutation: boolean;
	/** Dropping a column can CASCADE to the indexes, constraints and views that depend on it. */
	dropColumnCascade: boolean;
	/** The grid can filter and sort rows; `false` hides Filter and Sort. */
	filterSort: boolean;
	/** A connection can be opened in a read-only session the database itself enforces. */
	readOnly: boolean;
	/** How "Copy as SQL INSERT" writes literals; `null` hides it. */
	sqlInsert: SqlInsertDialect | null;
	/** The schema objects belong to when none is named; names in it are shown without it. */
	defaultSchema: string | null;
	/** The actions a foreign key can take; `false` when the engine has no foreign keys. */
	foreignKeys:
		| false
		| { onUpdate: readonly ForeignKeyAction[]; onDelete: readonly ForeignKeyAction[] };
	/**
	 * How a SELECT keeps only its first rows, as the runner's starter query writes it:
	 * `LIMIT n`, `SELECT TOP n` (SQL Server) or `FETCH FIRST n ROWS ONLY` (Oracle). `null` for
	 * engines without SQL.
	 */
	rowLimit: "limit" | "top" | "fetch-first" | null;
}

/** How a URL scheme names its database, and how the connect form and the website show it. */
export type ProtocolTraits = {
	/** The product the scheme connects to, when not the engine's label. */
	label?: string;
	/** A URL in the scheme's syntax. The connect form offers the schemes that have one. */
	example?: string;
} & (
	| {
			/** The server port when the URL names none. */
			defaultPort: number;
			/** The scheme the driver expects, for a wire-compatible alias it does not know. */
			driverScheme?: string;
			/** How a URL asks for TLS: a query parameter, or the scheme's TLS variant. */
			tls?: { param: string } | { scheme: string };
			/** What the URL path names, when not a database. */
			databaseLabel?: string;
	  }
	/** `scheme://<path>`: a local file, or `:memory:`. */
	| { file: true }
	/** A hosted database its client addresses by the URL alone (libSQL / Turso, Cloudflare D1). */
	| {
			hosted: true;
			/**
			 * The service to name instead of the URL's host, when that host is no address. Its
			 * presence also tells the connect form that the URL is
			 * `scheme://<account>/<database>?authToken=<token>`, so the form asks for those three.
			 */
			service?: string;
	  }
);

export type SqlInsertDialect = {
	/** Opening identifier quote; `[` closes with `]`. */
	quote: '"' | "`" | "[";
	/** `TRUE`/`FALSE`, or `1`/`0` where the engine has no boolean literal. */
	booleanKeywords: boolean;
	/** String literals treat a backslash as an escape, so it is doubled. */
	backslashEscapes: boolean;
	/** `N'…'`, so non-ASCII text survives a non-Unicode collation. */
	unicodePrefix: boolean;
};

type RowMutationCapability =
	| { rowMutation: true; rowMutationReason?: never }
	| { rowMutation: false; rowMutationReason: string };

/** `false` hides the Indexes tab and makes the index routes answer 400. */
type IndexCapability = {
	indexes:
		| false
		| {
				/** Access methods offered when creating an index; empty means no method picker. */
				methods: readonly string[];
				/** One line shown in the create form, or `null`. */
				createNote: string | null;
		  };
};

/** `false` hides the Logs tab: the engine runs inside DB Studio, so no server writes a log. */
type ServerLogsCapability = { serverLogs: boolean };

/** Whether the engine exposes stored procedures or functions in the Routines tab. */
type RoutinesCapability = { routines: boolean };

export type DatabaseEngine = DatabaseEngineBase &
	RowMutationCapability &
	IndexCapability &
	ServerLogsCapability &
	RoutinesCapability;

/** SQL Server has no RESTRICT; NO ACTION refuses the same changes. */
const MSSQL_FK_ACTIONS = ["NO ACTION", "CASCADE", "SET NULL", "SET DEFAULT"] as const;

export const DATABASE_ENGINES = {
	pg: {
		label: "PostgreSQL",
		protocols: {
			postgres: {
				defaultPort: 5432,
				tls: { param: "sslmode=require" },
				example: "postgres://user:password@localhost:5432/mydb",
			},
			postgresql: { defaultPort: 5432 },
			cockroachdb: { defaultPort: 26257, driverScheme: "postgresql", label: "CockroachDB" },
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT current_database() AS database_name, version() AS version;",
		liveMode: true,
		schemaSelector: true,
		cellDefault: true,
		schemaMutation: true,
		dropColumnCascade: true,
		filterSort: true,
		readOnly: true,
		rowLimit: "limit",
		sqlInsert: {
			quote: '"',
			booleanKeywords: true,
			backslashEscapes: false,
			unicodePrefix: false,
		},
		defaultSchema: "public",
		foreignKeys: { onUpdate: FOREIGN_KEY_ACTIONS, onDelete: FOREIGN_KEY_ACTIONS },
		rowMutation: true,
		indexes: {
			methods: ["btree", "hash", "gin", "gist", "spgist", "brin"],
			createNote: "Building an index blocks writes to this table until it finishes.",
		},
		serverLogs: true,
		routines: true,
	},
	mysql: {
		label: "MySQL",
		protocols: {
			mysql: {
				defaultPort: 3306,
				tls: { param: "sslmode=require" },
				example: "mysql://user:password@localhost:3306/mydb",
			},
			mysql2: { defaultPort: 3306 },
			mariadb: { defaultPort: 3306, driverScheme: "mysql", label: "MariaDB" },
			tidb: { defaultPort: 4000, driverScheme: "mysql", label: "TiDB" },
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT DATABASE() AS database_name, VERSION() AS version;",
		liveMode: true,
		schemaSelector: false,
		cellDefault: true,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: true,
		rowLimit: "limit",
		sqlInsert: {
			quote: "`",
			booleanKeywords: true,
			backslashEscapes: true,
			unicodePrefix: false,
		},
		defaultSchema: null,
		foreignKeys: { onUpdate: FOREIGN_KEY_ACTIONS, onDelete: FOREIGN_KEY_ACTIONS },
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: true,
		routines: true,
	},
	mssql: {
		label: "SQL Server",
		protocols: {
			mssql: { defaultPort: 1433 },
			sqlserver: {
				defaultPort: 1433,
				tls: { param: "encrypt=true" },
				example: "sqlserver://sa:password@localhost:1433/master",
			},
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT DB_NAME() AS database_name, @@VERSION AS version;",
		liveMode: true,
		schemaSelector: false,
		cellDefault: true,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: false,
		rowLimit: "top",
		sqlInsert: {
			quote: "[",
			booleanKeywords: false,
			backslashEscapes: false,
			unicodePrefix: true,
		},
		defaultSchema: "dbo",
		foreignKeys: { onUpdate: MSSQL_FK_ACTIONS, onDelete: MSSQL_FK_ACTIONS },
		rowMutation: true,
		indexes: {
			methods: [],
			createNote: "Building an index blocks writes to this table until it finishes.",
		},
		serverLogs: true,
		routines: true,
	},
	mongodb: {
		label: "MongoDB",
		protocols: {
			mongodb: {
				defaultPort: 27017,
				tls: { param: "tls=true" },
				example: "mongodb://user:password@localhost:27017/mydb",
			},
			"mongodb+srv": { defaultPort: 27017 },
		},
		dataModel: "document",
		editorLanguage: "json",
		exampleQuery: '{ "collection": "example", "operation": "count" }',
		liveMode: false,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: false,
		rowLimit: null,
		sqlInsert: null,
		defaultSchema: null,
		foreignKeys: false,
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: true,
		routines: false,
	},
	sqlite: {
		label: "SQLite / libSQL / D1",
		protocols: {
			sqlite: { file: true, label: "SQLite", example: "sqlite:///absolute/path/to/app.db" },
			libsql: {
				hosted: true,
				label: "Turso",
				example: "libsql://my-db-my-org.turso.io?authToken=TOKEN",
			},
			d1: {
				hosted: true,
				service: "Cloudflare D1",
				label: "Cloudflare D1",
				example: "d1://ACCOUNT_ID/DATABASE_ID?authToken=API_TOKEN",
			},
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT sqlite_version() AS version, CURRENT_TIMESTAMP AS database_time;",
		liveMode: true,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: false,
		rowLimit: "limit",
		sqlInsert: {
			quote: '"',
			booleanKeywords: true,
			backslashEscapes: false,
			unicodePrefix: false,
		},
		defaultSchema: null,
		foreignKeys: { onUpdate: FOREIGN_KEY_ACTIONS, onDelete: FOREIGN_KEY_ACTIONS },
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: false,
		routines: false,
	},
	redis: {
		label: "Redis",
		protocols: {
			redis: {
				defaultPort: 6379,
				tls: { scheme: "rediss" },
				databaseLabel: "Database index",
				example: "redis://:password@localhost:6379/0",
			},
			rediss: { defaultPort: 6379 },
		},
		dataModel: "key-value",
		editorLanguage: "plaintext",
		exampleQuery: "PING",
		liveMode: false,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: false,
		dropColumnCascade: false,
		filterSort: false,
		readOnly: false,
		rowLimit: null,
		sqlInsert: null,
		defaultSchema: null,
		foreignKeys: false,
		rowMutation: true,
		indexes: false,
		serverLogs: true,
		routines: false,
	},
	duckdb: {
		label: "DuckDB",
		protocols: { duckdb: { file: true, example: "duckdb:///absolute/path/to/data.duckdb" } },
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT current_database() AS database_name, version() AS version;",
		liveMode: true,
		schemaSelector: false,
		cellDefault: true,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: true,
		rowLimit: "limit",
		sqlInsert: {
			quote: '"',
			booleanKeywords: true,
			backslashEscapes: false,
			unicodePrefix: false,
		},
		defaultSchema: null,
		foreignKeys: { onUpdate: ["NO ACTION", "RESTRICT"], onDelete: ["NO ACTION", "RESTRICT"] },
		rowMutation: true,
		indexes: {
			methods: [],
			createNote:
				"DuckDB cannot alter or rename a table that has an index, or alter or drop a column an index covers.",
		},
		serverLogs: false,
		routines: false,
	},
	oracle: {
		label: "Oracle",
		protocols: {
			oracle: {
				defaultPort: 1521,
				databaseLabel: "Service name",
				example: "oracle://user:password@localhost:1521/FREEPDB1",
			},
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT SYS_CONTEXT('USERENV', 'DB_NAME') AS database_name FROM dual",
		liveMode: true,
		schemaSelector: false,
		cellDefault: true,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: false,
		rowLimit: "fetch-first",
		sqlInsert: {
			quote: '"',
			booleanKeywords: false,
			backslashEscapes: false,
			unicodePrefix: false,
		},
		defaultSchema: null,
		foreignKeys: {
			onUpdate: ["NO ACTION", "RESTRICT"],
			onDelete: ["NO ACTION", "RESTRICT", "CASCADE", "SET NULL"],
		},
		rowMutation: true,
		indexes: {
			methods: [],
			createNote: "Building an index blocks writes to this table until it finishes.",
		},
		serverLogs: true,
		routines: true,
	},
	clickhouse: {
		label: "ClickHouse",
		protocols: {
			clickhouse: {
				defaultPort: 8123,
				tls: { scheme: "clickhouses" },
				example: "clickhouse://default:password@localhost:8123/default",
			},
			clickhouses: { defaultPort: 8443 },
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
		exampleQuery: "SELECT currentDatabase() AS database_name, version() AS version",
		liveMode: false,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: true,
		rowLimit: "limit",
		sqlInsert: {
			quote: "`",
			booleanKeywords: true,
			backslashEscapes: true,
			unicodePrefix: false,
		},
		defaultSchema: null,
		foreignKeys: false,
		indexes: false,
		rowMutation: false,
		rowMutationReason:
			"Use a SQL query to update or delete ClickHouse rows; sorting keys are not unique.",
		serverLogs: true,
		routines: false,
	},
} satisfies Record<DatabaseTypeSchema, DatabaseEngine>;

/** Maps a URL scheme without the trailing colon (e.g. `"postgresql"`) to its db type. */
export const dbTypeFromProtocol = (protocol: string): DatabaseTypeSchema | undefined =>
	DATABASE_TYPES.find((type) => Object.hasOwn(DATABASE_ENGINES[type].protocols, protocol));

/** A user name or password percent-encoded, keeping the escapes it already has (`%23`). */
const encodeUrlPart = (value: string) =>
	value.replace(/%(?![0-9a-f]{2})|[^%]/giu, (char) => encodeURIComponent(char));

/**
 * `url` with its user name and password percent-encoded, so a password typed with `#`, `?` or `/`
 * (`postgres://ada:p#ss@db/shop`) opens `db` instead of ending the credentials early. The
 * credentials run to the last `@`, unless the text before that `@` holds a query
 * (`?application_name=me@laptop`). File URLs and URLs whose every `@` sits before the path are
 * kept as typed.
 */
export const encodeUrlCredentials = (url: string): string => {
	const [, typed = "", rest = ""] = url.match(/^([a-z][a-z0-9+.-]*):\/\/(.*)$/is) ?? [];
	const scheme = typed.toLowerCase();
	const dbType = dbTypeFromProtocol(scheme);

	const protocols: Readonly<Record<string, ProtocolTraits>> | undefined =
		dbType && DATABASE_ENGINES[dbType].protocols;

	const traits = protocols?.[scheme];
	const at = rest.lastIndexOf("@");
	const authorityEnd = rest.search(/[/?#]/);

	if (!traits || "file" in traits || authorityEnd < 0 || at < authorityEnd) return url;

	if (/\?[^@]*=/.test(rest.slice(authorityEnd, at))) return url;

	const credentials = rest.slice(0, at);
	const colon = credentials.indexOf(":");

	const userinfo =
		colon < 0
			? encodeUrlPart(credentials)
			: `${encodeUrlPart(credentials.slice(0, colon))}:${encodeUrlPart(credentials.slice(colon + 1))}`;

	return `${typed}://${userinfo}@${rest.slice(at + 1)}`;
};

/**
 * A connection URL as pasted from a `.env` file or a Prisma schema: without its `export NAME=`
 * prefix and matching outer quotes, with Prisma's SQLite `file:` URL (`file:./dev.db`,
 * `file:/abs.db`, `file:///abs.db`) as `sqlite://`, and with its credentials encoded
 * (`encodeUrlCredentials`).
 */
export const pastedConnectionUrl = (text: string): string => {
	const value = text.trim().replace(/^(?:export\s+)?[a-z_][a-z0-9_]*\s*=\s*/i, "");
	const url = (value.match(/^(["'])(.*)\1$/s)?.[2] ?? value).trim();

	return /^file:/i.test(url)
		? `sqlite://${url.slice(5).replace(/^\/\/(?=\/)/, "")}`
		: encodeUrlCredentials(url);
};

/** The engine a pasted connection URL names by its scheme, if any. */
export const pastedUrlDbType = (text: string): DatabaseTypeSchema | undefined =>
	dbTypeFromProtocol(pastedConnectionUrl(text).split("://")[0]?.toLowerCase() ?? "");
