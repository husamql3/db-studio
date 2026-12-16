import { DATABASE_TYPES, type DatabaseTypeSchema } from "./database.types.js";

export type DataModel = "relational" | "document" | "key-value";

interface DatabaseEngineBase {
	label: string;
	/** URL schemes; the first is canonical. */
	protocols: Readonly<Record<string, ProtocolTraits>>;
	dataModel: DataModel;
	editorLanguage: "pgsql" | "json" | "plaintext";
	liveMode: boolean;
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
	/**
	 * How a SELECT keeps only its first rows, as the runner's starter query writes it:
	 * `LIMIT n`, `SELECT TOP n` (SQL Server) or `FETCH FIRST n ROWS ONLY` (Oracle). `null` for
	 * engines without SQL.
	 */
	rowLimit: "limit" | "top" | "fetch-first" | null;
}

/** How a URL scheme names its database. */
export type ProtocolTraits =
	| {
			/** The server port when the URL names none. */
			defaultPort: number;
			/** The scheme the driver expects, for a wire-compatible alias it does not know. */
			driverScheme?: string;
	  }
	/** `scheme://<path>`: a local file, or `:memory:`. */
	| { file: true }
	/** A hosted database its client addresses by the URL alone (libSQL / Turso, Cloudflare D1). */
	| { hosted: true };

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

export const DATABASE_ENGINES = {
	pg: {
		label: "PostgreSQL",
		protocols: {
			postgres: { defaultPort: 5432 },
			postgresql: { defaultPort: 5432 },
			cockroachdb: { defaultPort: 26257, driverScheme: "postgresql" },
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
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
			mysql: { defaultPort: 3306 },
			mysql2: { defaultPort: 3306 },
			mariadb: { defaultPort: 3306, driverScheme: "mysql" },
			tidb: { defaultPort: 4000, driverScheme: "mysql" },
		},
		dataModel: "relational",
		editorLanguage: "pgsql",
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
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: true,
		routines: true,
	},
	mssql: {
		label: "SQL Server",
		protocols: { mssql: { defaultPort: 1433 }, sqlserver: { defaultPort: 1433 } },
		dataModel: "relational",
		editorLanguage: "pgsql",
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
		protocols: { mongodb: { defaultPort: 27017 }, "mongodb+srv": { defaultPort: 27017 } },
		dataModel: "document",
		editorLanguage: "json",
		liveMode: false,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: true,
		dropColumnCascade: false,
		filterSort: true,
		readOnly: false,
		rowLimit: null,
		sqlInsert: null,
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: true,
		routines: false,
	},
	sqlite: {
		label: "SQLite / libSQL / D1",
		protocols: { sqlite: { file: true }, libsql: { hosted: true }, d1: { hosted: true } },
		dataModel: "relational",
		editorLanguage: "pgsql",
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
		rowMutation: true,
		indexes: { methods: [], createNote: null },
		serverLogs: false,
		routines: false,
	},
	redis: {
		label: "Redis",
		protocols: { redis: { defaultPort: 6379 }, rediss: { defaultPort: 6379 } },
		dataModel: "key-value",
		editorLanguage: "plaintext",
		liveMode: false,
		schemaSelector: false,
		cellDefault: false,
		schemaMutation: false,
		dropColumnCascade: false,
		filterSort: false,
		readOnly: false,
		rowLimit: null,
		sqlInsert: null,
		rowMutation: true,
		indexes: false,
		serverLogs: true,
		routines: false,
	},
	duckdb: {
		label: "DuckDB",
		protocols: { duckdb: { file: true } },
		dataModel: "relational",
		editorLanguage: "pgsql",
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
		protocols: { oracle: { defaultPort: 1521 } },
		dataModel: "relational",
		editorLanguage: "pgsql",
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
		protocols: { clickhouse: { defaultPort: 8123 }, clickhouses: { defaultPort: 8443 } },
		dataModel: "relational",
		editorLanguage: "pgsql",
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
