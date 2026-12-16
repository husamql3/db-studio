import { dbTypeFromProtocol, DATABASE_ENGINES as E } from "@db-studio/shared/types";

/** How the Fields form asks for a connection: a server address, a file, or a hosted SQLite. */
type FieldsKind = "server" | "file" | "libsql" | "d1";

/** How the SSL/TLS switch changes the URL: a query parameter, or a TLS scheme. */
type TlsOption = { param: string } | { scheme: string };

export interface FormEngine {
	id: string;
	label: string;
	scheme: string;
	kind: FieldsKind;
	/** A URL in this engine's syntax, shown as a template in URL mode. */
	example: string;
	defaultPort?: number;
	/** Absent when the engine has no SSL/TLS switch. */
	tls?: TlsOption;
	/** What the URL path names, when not a database. */
	databaseLabel?: string;
}

/** Every engine the connect form offers, in `DATABASE_ENGINES` order. */
export const FORM_ENGINES = [
	{
		id: "postgres",
		label: E.pg.label,
		scheme: "postgres",
		kind: "server",
		example: "postgres://user:password@localhost:5432/mydb",
		defaultPort: E.pg.protocols.postgres.defaultPort,
		tls: { param: "sslmode=require" },
	},
	{
		id: "mysql",
		label: E.mysql.label,
		scheme: "mysql",
		kind: "server",
		example: "mysql://user:password@localhost:3306/mydb",
		defaultPort: E.mysql.protocols.mysql.defaultPort,
		tls: { param: "sslmode=require" },
	},
	{
		id: "mssql",
		label: E.mssql.label,
		scheme: "sqlserver",
		kind: "server",
		example: "sqlserver://sa:password@localhost:1433/master",
		defaultPort: E.mssql.protocols.sqlserver.defaultPort,
		tls: { param: "encrypt=true" },
	},
	{
		id: "mongodb",
		label: E.mongodb.label,
		scheme: "mongodb",
		kind: "server",
		example: "mongodb://user:password@localhost:27017/mydb",
		defaultPort: E.mongodb.protocols.mongodb.defaultPort,
		tls: { param: "tls=true" },
	},
	{
		id: "sqlite",
		label: "SQLite",
		scheme: "sqlite",
		kind: "file",
		example: "sqlite:///absolute/path/to/app.db",
	},
	{
		id: "libsql",
		label: "libSQL / Turso",
		scheme: "libsql",
		kind: "libsql",
		example: "libsql://my-db-my-org.turso.io?authToken=TOKEN",
	},
	{
		id: "d1",
		label: "Cloudflare D1",
		scheme: "d1",
		kind: "d1",
		example: "d1://ACCOUNT_ID/DATABASE_ID?authToken=API_TOKEN",
	},
	{
		id: "redis",
		label: E.redis.label,
		scheme: "redis",
		kind: "server",
		example: "redis://:password@localhost:6379/0",
		defaultPort: E.redis.protocols.redis.defaultPort,
		tls: { scheme: "rediss" },
		databaseLabel: "Database index",
	},
	{
		id: "duckdb",
		label: E.duckdb.label,
		scheme: "duckdb",
		kind: "file",
		example: "duckdb:///absolute/path/to/data.duckdb",
	},
	{
		id: "oracle",
		label: E.oracle.label,
		scheme: "oracle",
		kind: "server",
		example: "oracle://user:password@localhost:1521/FREEPDB1",
		defaultPort: E.oracle.protocols.oracle.defaultPort,
		databaseLabel: "Service name",
	},
	{
		id: "clickhouse",
		label: E.clickhouse.label,
		scheme: "clickhouse",
		kind: "server",
		example: "clickhouse://default:password@localhost:8123/default",
		defaultPort: E.clickhouse.protocols.clickhouse.defaultPort,
		tls: { scheme: "clickhouses" },
	},
] as const satisfies readonly FormEngine[];

export type FormEngineId = (typeof FORM_ENGINES)[number]["id"];

/**
 * Driver texts that say the server refuses a connection without TLS: PostgreSQL's `pg_hba.conf`
 * refusal, MySQL's `require_secure_transport`, and the wording other servers and proxies use.
 */
const TLS_REQUIRED =
	/no pg_hba\.conf entry .*no encryption|insecure transport are prohibited|SSL (?:connection )?is required|requires? (?:an? )?(?:SSL|TLS|encrypted)/i;

/**
 * `url` with SSL turned on the way the Fields form's switch does (`sslmode=require`,
 * `rediss://`), when `error` says the server only accepts SSL; `undefined` otherwise, or when the
 * engine has no switch or the URL already turned it on.
 */
export const sslRetryUrl = (url: string, error: string): string | undefined => {
	if (!TLS_REQUIRED.test(error)) return undefined;
	const [, typed = "", rest = ""] = url.match(/^([a-z][a-z0-9+.-]*):\/\/(.*)$/is) ?? [];
	const dbType = dbTypeFromProtocol(typed.toLowerCase());

	const engines: readonly FormEngine[] = FORM_ENGINES;

	const tls = engines.find(
		(engine) => engine.tls && dbTypeFromProtocol(engine.scheme) === dbType,
	)?.tls;

	if (!dbType || !tls) return undefined;

	if ("scheme" in tls) {
		return typed.toLowerCase() === tls.scheme ? undefined : `${tls.scheme}://${rest}`;
	}

	const [key] = tls.param.split("=");
	const existing = new RegExp(`([?&])${key}=[^&#]*`, "i");

	const next = existing.test(url)
		? url.replace(existing, `$1${tls.param}`)
		: `${url}${url.includes("?") ? "&" : "?"}${tls.param}`;

	return next === url ? undefined : next;
};

export interface ConnectionFields {
	host: string;
	port: string;
	user: string;
	password: string;
	database: string;
	tls: boolean;
	/** A file engine's path, as the server sees it. */
	file: string;
	/** libSQL / D1 API token. */
	token: string;
}

export const EMPTY_FIELDS: ConnectionFields = {
	host: "",
	port: "",
	user: "",
	password: "",
	database: "",
	tls: false,
	file: "",
	token: "",
};

const enc = encodeURIComponent;

/**
 * The connection URL the fields describe. Credentials and the database are percent-encoded so
 * `@`, `#`, `?` and `/` stay part of them; a file path is passed as typed, since the server reads
 * it unparsed. An empty port leaves the scheme's default.
 */
export const buildConnectionUrl = (engine: FormEngine, f: ConnectionFields): string => {
	const query = (params: [string, string][]) => {
		const set = params.filter(([, value]) => value);

		return set.length ? `?${set.map(([key, value]) => `${key}=${enc(value)}`).join("&")}` : "";
	};

	switch (engine.kind) {
		case "file":
			return `${engine.scheme}://${f.file.trim()}`;
		case "libsql":
			return `libsql://${f.host.trim()}${query([["authToken", f.token]])}`;
		case "d1":
			return `d1://${enc(f.host.trim())}/${enc(f.database.trim())}${query([["authToken", f.token]])}`;
		case "server": {
			const tls = f.tls ? engine.tls : undefined;
			const scheme = tls && "scheme" in tls ? tls.scheme : engine.scheme;
			const credentials = f.password ? `${enc(f.user)}:${enc(f.password)}` : enc(f.user);
			const auth = credentials ? `${credentials}@` : "";
			const port = f.port.trim() ? `:${f.port.trim()}` : "";
			const database = f.database.trim() ? `/${enc(f.database.trim())}` : "";
			const params = tls && "param" in tls ? `?${tls.param}` : "";

			return `${scheme}://${auth}${f.host.trim() || "localhost"}${port}${database}${params}`;
		}
	}
};

/** Whether the fields are enough to try connecting; a server host defaults to localhost. */
export const canConnect = (engine: FormEngine, f: ConnectionFields) => {
	if (engine.kind === "file") return Boolean(f.file.trim());

	if (engine.kind === "d1") return Boolean(f.host.trim() && f.database.trim());

	if (engine.kind === "libsql") return Boolean(f.host.trim());

	return true;
};
