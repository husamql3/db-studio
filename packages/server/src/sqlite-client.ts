import type { Client, Value } from "@libsql/client";
import { fileSize } from "@/file-size.js";

/** Exactly what the adapter's toSqliteValue produces. */
export type SqlParam = null | string | number | bigint;

export interface SqlStatement {
	sql: string;
	args: SqlParam[];
}

/** libsql's ResultSet already has this shape. */
export interface SqlResult {
	columns: string[];
	rows: ArrayLike<Value>[];
	rowsAffected: number;
}

interface SqliteInfo {
	name: string;
	size: string;
	version: string;
}

/** The server refused the credentials: a libSQL server's authToken or D1's API token. */
export class SqliteAuthRefused extends Error {}

export interface SqliteClient {
	execute(stmt: SqlStatement | string): Promise<SqlResult>;
	/**
	 * One transaction: any failing statement rolls back every statement. The error names the
	 * failing statement in `statementIndex` where the server says which (libSQL does; D1 does not).
	 */
	batch(stmts: (SqlStatement | string)[], mode: "read" | "write"): Promise<SqlResult[]>;
	/**
	 * rebuildTable can turn foreign keys off, so the DROP TABLE of a rebuild fires no action on
	 * the rows that reference the table. D1 always enforces them.
	 */
	readonly canSuspendForeignKeys: boolean;
	/** Replaces a table by CREATE tmp / INSERT SELECT / DROP / RENAME (+ index/trigger SQL). */
	rebuildTable(statements: string[]): Promise<void>;
	info(): Promise<SqliteInfo>;
	close(): void;
}

// libSQL / Turso answer a bad or missing authToken with HTTP 401 or 403.
const refusedAuth = (e: Error): never => {
	throw /HTTP status (401|403)\b/.test(e.message)
		? new SqliteAuthRefused(e.message, { cause: e })
		: e;
};

export const fromLibsql = (client: Client): SqliteClient => ({
	execute: (stmt) => client.execute(stmt).catch(refusedAuth),
	batch: (stmts, mode) => client.batch(stmts, mode).catch(refusedAuth),
	// DROP TABLE runs an implicit DELETE, which would fire ON DELETE CASCADE on child tables.
	// PRAGMA foreign_keys is a no-op inside a transaction and does not outlive one request on
	// a remote server; migrate() turns it off, runs the statements in one transaction on one
	// connection, and turns it back on even when a statement fails.
	canSuspendForeignKeys: true,
	rebuildTable: async (statements) => {
		await client.migrate(statements).catch(refusedAuth);
	},
	info: async () => {
		const [databases, version] = await Promise.all([
			client.execute("PRAGMA database_list"),
			client.execute("SELECT sqlite_version()"),
		]);

		const file = databases.rows.find((row) => row.name === "main")?.file;

		return {
			name: "main",
			// A remote server reports its own filesystem path; there is nothing local to stat.
			size:
				client.protocol === "file" ? fileSize(typeof file === "string" ? file : "") : "N/A",
			version: `SQLite ${version.rows[0]?.[0]}`,
		};
	},
	close: () => client.close(),
});
