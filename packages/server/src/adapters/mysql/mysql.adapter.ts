import {
	type ColumnInfoSchemaType,
	connectionInfoSchema,
	type ConnectionInfoSchemaType,
	DATA_TYPE_OF_LABEL,
	type DatabaseInfoSchemaType,
	type DatabaseSchemaType,
	type FieldDataType,
	type IndexInfoSchemaType,
	type RoutineInfoSchemaType,
	type ServerLogLevel,
	type ServerLogsResult,
	StandardizedDataType,
} from "@db-studio/shared/types";
import type { FieldPacket, ResultSetHeader, RowDataPacket } from "mysql2";
import type { Connection } from "mysql2/promise";
import type {
	AlterColumnParams,
	DbParams,
	DeleteTableParams,
	TableParams,
} from "@/adapters/adapter.interface.js";
import {
	type DriverErrorClass,
	probeOnce,
	READ_ONLY_MESSAGE,
} from "@/adapters/base.adapter.js";
import {
	logDetail,
	logsUnavailable,
	newestEntries,
	SERVER_LOGS_LIMIT,
	SERVER_LOGS_MARKER,
} from "@/adapters/server-logs.js";
import {
	fullForeignKeyName,
	flagOrJsonTarget,
	groupKeyColumns,
	SqlAdapter,
	sqlStateStatus,
	type TransactionControl,
	transactionStatements,
} from "@/adapters/sql.adapter.js";
import type { ServerAddress } from "@/connection-url.js";
import type { ConnectorFor } from "@/connectors/index.js";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";
import {
	formatMysqlDefaultValue,
	mapColumnTypeToMysql,
	mysqlFilters,
	mysqlKeyset,
	quoteMysqlIdent,
	standardizeMysqlDataTypeLabel,
} from "./mysql.query-builder.js";

const MYSQL_FK_VIOLATION = 1451;
const MYSQL_FK_DEPENDENCY = 1217;
const MYSQL_DUP_KEYNAME = 1061;
const MYSQL_DROP_INDEX_FK = 1553;

/**
 * The column or name cannot be indexed: identifier too long (1059), key too long (1071),
 * engine cannot index the column (1167), TEXT/BLOB without a prefix length (1170),
 * bad index name (1280), JSON column (3152).
 */
const MYSQL_CANNOT_INDEX = new Set([1059, 1071, 1167, 1170, 1280, 3152]);
const MYSQL_TABLE_ACCESS_DENIED = 1142;
const MYSQL_NO_SUCH_TABLE = 1146;
const MYSQL_READ_ONLY = 1792;

/** ER_UNSUPPORTED_PS: the prepared protocol refuses the statement; the text protocol takes it. */
const MYSQL_UNSUPPORTED_PS = 1295;

/**
 * The user may not reach a database (1044), table (1142), column (1143) or routine (1370), or
 * lacks a privilege the statement needs (1227). MySQL files these under SQLSTATE class 42 too.
 */
const MYSQL_ACCESS_DENIED = new Set([1044, 1142, 1143, 1227, 1370]);

/**
 * Errors MySQL files under the general SQLSTATE HY000: a CHECK constraint (3819) or a NOT NULL
 * column without a default (1364) is 409; a value the column type cannot hold (1366) or truncated
 * (1265) is 400.
 */
const STATUS_BY_ERRNO = new Map([
	[3819, 409],
	[1364, 409],
	[1366, 400],
	[1265, 400],
]);

/**
 * The server cannot be reached or refused the login: access denied (1045), cannot connect to
 * the local (2002) or remote (2003) server.
 */
const MYSQL_UNREACHABLE_ERRNOS = new Set([1045, 2002, 2003]);

const MYSQL_UNREACHABLE_CODES = new Set([
	"ER_ACCESS_DENIED_ERROR",
	"ER_BAD_HOST_ERROR",
	"PROTOCOL_CONNECTION_LOST",
]);

/**
 * One table cannot be read: its file (29, 1017) or tablespace (1812) is gone, its storage engine
 * fails (1030), it is crashed (1194, 1195), or the user may not SELECT from it (1142).
 */
const MYSQL_UNREADABLE_TABLE = new Set([
	29,
	1017,
	1030,
	1194,
	1195,
	1812,
	MYSQL_TABLE_ACCESS_DENIED,
]);

const MYSQL_LOG_LEVELS: Record<string, ServerLogLevel> = {
	System: "info",
	Error: "error",
	Warning: "warning",
	Note: "info",
};

export class MySqlAdapter extends SqlAdapter<Connection> {
	/** Asked once per open connection: every database of a server runs the same software. */
	private isMariaDb = probeOnce(async (server: ConnectorFor<"mysql">) => {
		const [row] = await this.rows<{ mariadb: number | string }>(
			await server.pool(),
			"SELECT VERSION() LIKE '%MariaDB%' AS mariadb",
		);

		return Number(row?.mariadb) === 1;
	});

	protected override classifyDriverError(e: Error): DriverErrorClass | undefined {
		const { code, errno, sqlState } = e as {
			code?: string;
			errno?: number;
			sqlState?: string;
		};

		if (errno === MYSQL_READ_ONLY) return { status: 403, message: READ_ONLY_MESSAGE };

		if (errno !== undefined && MYSQL_ACCESS_DENIED.has(errno)) return { status: 403 };

		// Dropped, renamed, or a stale URL after switching databases.
		if (errno === MYSQL_NO_SUCH_TABLE) return { status: 404 };

		if (
			(errno !== undefined && MYSQL_UNREACHABLE_ERRNOS.has(errno)) ||
			(code !== undefined && MYSQL_UNREACHABLE_CODES.has(code))
		)
			return { status: 503 };

		const status =
			(errno !== undefined && STATUS_BY_ERRNO.get(errno)) || sqlStateStatus(sqlState);

		return status ? { status } : undefined;
	}

	/** SQLSTATE class 42 (syntax error, missing table or column), but for an access denial. */
	protected override queryError(e: Error) {
		// SAFETY: both fields are optional; mysql2 sets them on every error the server sends.
		const { errno, sqlState } = e as { errno?: number; sqlState?: string };

		return sqlState?.startsWith("42") &&
			!(errno !== undefined && MYSQL_ACCESS_DENIED.has(errno))
			? { status: 400 }
			: undefined;
	}

	protected readonly quoteIdentifier = quoteMysqlIdent;
	protected readonly engine = "mysql";
	protected readonly placeholder = () => "?";
	protected readonly filterDialect = mysqlFilters;
	protected readonly paging = mysqlKeyset;
	// MySQL has no DEFAULT VALUES.
	protected override async insertDefaultsSql() {
		return "() VALUES ()";
	}

	protected async connect<T>(db: string, work: (conn: Connection) => Promise<T>) {
		return work(await connector("mysql").pool(db));
	}

	protected async rows<T>(conn: Connection, sql: string, values: unknown[] = []) {
		const [rows] = await conn.execute(sql, values as any);

		return rows as T[];
	}

	protected async execute(conn: Connection, sql: string, values: unknown[] = []) {
		const [result] = await conn.execute<ResultSetHeader>(sql, values as any);

		return result.affectedRows;
	}

	protected override async session<T>(
		db: string,
		work: (conn: Connection, control: TransactionControl) => Promise<T>,
	) {
		const connection = await (await connector("mysql").pool(db)).getConnection();

		try {
			return await work(
				connection,
				transactionStatements((sql) => connection.query(sql)),
			);
		} finally {
			connection.release();
		}
	}

	protected isFkViolation(e: unknown) {
		return (e as { errno?: number }).errno === MYSQL_FK_VIOLATION;
	}

	protected override async writeTarget(conn: Connection, tableName: string) {
		return flagOrJsonTarget(await this.columnInfo(conn, tableName));
	}

	async getDatabasesList(): Promise<DatabaseInfoSchemaType[]> {
		return this.connect("", (conn) =>
			this.rows<DatabaseInfoSchemaType>(
				conn,
				`SELECT
				  s.SCHEMA_NAME AS name,
				  CONCAT(ROUND(COALESCE(SUM(t.data_length + t.index_length), 0) / 1024 / 1024, 2), ' MB') AS size,
				  CURRENT_USER() AS owner,
				  s.DEFAULT_CHARACTER_SET_NAME AS encoding
				FROM information_schema.SCHEMATA s
				LEFT JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = s.SCHEMA_NAME
				WHERE (s.SCHEMA_NAME NOT IN ('information_schema', 'mysql', 'performance_schema', 'sys') OR s.SCHEMA_NAME = DATABASE())
				GROUP BY s.SCHEMA_NAME, s.DEFAULT_CHARACTER_SET_NAME
				ORDER BY s.SCHEMA_NAME`,
			),
		);
	}

	async getCurrentDatabase(): Promise<DatabaseSchemaType> {
		const [current] = await this.connect("", (conn) =>
			this.rows<DatabaseSchemaType>(conn, "SELECT DATABASE() AS db"),
		);

		return current;
	}

	async getDatabaseConnectionInfo(server: ServerAddress): Promise<ConnectionInfoSchemaType> {
		const [info] = await this.connect("", (conn) =>
			this.rows<Record<string, unknown>>(
				conn,
				`SELECT
					VERSION() AS version,
					COALESCE(DATABASE(), '') AS \`database\`,
					CURRENT_USER() AS user,
					(SELECT COUNT(*) FROM information_schema.PROCESSLIST) AS active_connections,
					@@max_connections AS max_connections`,
			),
		);

		return connectionInfoSchema.parse({ ...info, ...server });
	}

	async getRoutines({ db }: DbParams): Promise<RoutineInfoSchemaType[]> {
		return this.connect(db, async (conn) => {
			const routines = await this.rows<Omit<RoutineInfoSchemaType, "definition">>(
				conn,
				`SELECT ROUTINE_NAME AS routineName,
				ROUTINE_SCHEMA AS schemaName,
				LOWER(ROUTINE_TYPE) AS routineType,
				NULL AS signature,
				CASE WHEN ROUTINE_TYPE = 'FUNCTION' THEN DATA_TYPE ELSE NULL END AS returnType,
				EXTERNAL_LANGUAGE AS language
			FROM information_schema.ROUTINES
			WHERE ROUTINE_SCHEMA = DATABASE()
			ORDER BY ROUTINE_NAME`,
			);

			// ROUTINE_DEFINITION holds only the body; SHOW CREATE gives a statement the runner can
			// run. Its column is NULL when the user may not read the routine's source.
			return Promise.all(
				routines.map(async (routine) => {
					const kind = routine.routineType === "procedure" ? "Procedure" : "Function";

					const [created] = await this.rows<Record<string, string | null>>(
						conn,
						`SHOW CREATE ${kind.toUpperCase()} ${quoteMysqlIdent(routine.routineName)}`,
					);

					return { ...routine, definition: created?.[`Create ${kind}`] ?? null };
				}),
			);
		});
	}

	protected columnType(
		_conn: Connection,
		{ columnType, isArray }: Pick<FieldDataType, "columnType" | "isArray">,
	) {
		return mapColumnTypeToMysql(columnType, isArray);
	}

	protected autoIncrementSql() {
		return "AUTO_INCREMENT";
	}

	protected override defaultSql(_conn: Connection, value: string, type: string) {
		return formatMysqlDefaultValue(value, type);
	}

	protected override readonly keysAsTableConstraints = true;

	protected override readonly foreignKeyName = fullForeignKeyName;

	protected override readonly tableOptions =
		" ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";

	protected override async dropTable(
		conn: Connection,
		{ tableName, db, cascade }: DeleteTableParams,
	) {
		const drop = `DROP TABLE ${quoteMysqlIdent(tableName)}`;

		if (!cascade) {
			await this.execute(conn, drop);

			return;
		}

		await this.session(db, async (connection) => {
			await this.execute(connection, "SET FOREIGN_KEY_CHECKS = 0");

			try {
				await this.execute(connection, drop);
			} finally {
				// The connection goes back to the pool, so it must check foreign keys again; one
				// that cannot be reset is closed instead, which keeps it out of the pool.
				await this.execute(connection, "SET FOREIGN_KEY_CHECKS = 1").catch((e: unknown) => {
					connection.destroy();
					throw e;
				});
			}
		});
	}

	protected override isDropRefused(e: unknown) {
		const { errno } = e as { errno?: number };

		return errno === MYSQL_FK_DEPENDENCY || errno === MYSQL_FK_VIOLATION;
	}

	async getTableSchema({ tableName, db }: TableParams): Promise<string> {
		const createTableSql = await this.connect(db, async (conn) => {
			await this.requireTable(conn, tableName);

			const [row] = await this.rows<Record<string, string>>(
				conn,
				`SHOW CREATE TABLE ${quoteMysqlIdent(tableName)}`,
			);

			return row?.["Create Table"];
		});

		// A view answers with "Create View" instead.
		if (!createTableSql) {
			throw new HTTPException(500, {
				message: `Failed to retrieve schema for table "${tableName}"`,
			});
		}

		return createTableSql;
	}

	async getTableColumns({ tableName, db }: TableParams): Promise<ColumnInfoSchemaType[]> {
		return this.connect(db, (conn) => this.columnInfo(conn, tableName));
	}

	private async columnInfo(
		conn: Connection,
		tableName: string,
	): Promise<ColumnInfoSchemaType[]> {
		// MariaDB stores JSON as LONGTEXT guarded by a json_valid() column check.
		const isJsonCheckedText = (await this.isMariaDb(connector("mysql")))
			? `EXISTS (
			    SELECT 1 FROM information_schema.CHECK_CONSTRAINTS cc
			    WHERE cc.CONSTRAINT_SCHEMA = c.TABLE_SCHEMA
			      AND cc.TABLE_NAME = c.TABLE_NAME
			      AND cc.CHECK_CLAUSE = CONCAT('json_valid(\`', c.COLUMN_NAME, '\`)')
			  )`
			: "FALSE";

		const rows = await this.rows<{
			columnName: string;
			dataType: string;
			columnType: string;
			isJsonText: number | boolean;
			isNullable: number | boolean;
			columnDefault: string | null;
			isPrimaryKey: number | boolean;
			isForeignKey: number | boolean;
			referencedTable: string | null;
			referencedSchema: string | null;
			referencedColumn: string | null;
		}>(
			conn,
			`SELECT
			  c.COLUMN_NAME            AS columnName,
			  c.DATA_TYPE              AS dataType,
			  c.COLUMN_TYPE            AS columnType,
			  ${isJsonCheckedText}     AS isJsonText,
			  (c.IS_NULLABLE = 'YES')  AS isNullable,
			  c.COLUMN_DEFAULT         AS columnDefault,
			  (c.COLUMN_KEY = 'PRI')   AS isPrimaryKey,
			  (kcu.REFERENCED_TABLE_NAME IS NOT NULL) AS isForeignKey,
			  kcu.REFERENCED_TABLE_NAME  AS referencedTable,
			  -- Tables of this database are listed without a schema: only another database's is named.
			  NULLIF(kcu.REFERENCED_TABLE_SCHEMA, DATABASE()) AS referencedSchema,
			  kcu.REFERENCED_COLUMN_NAME AS referencedColumn
			FROM information_schema.COLUMNS c
			-- A column in several foreign keys shows the first by name.
			LEFT JOIN information_schema.KEY_COLUMN_USAGE kcu
			  ON  c.TABLE_SCHEMA            = kcu.TABLE_SCHEMA
			  AND c.TABLE_NAME              = kcu.TABLE_NAME
			  AND c.COLUMN_NAME             = kcu.COLUMN_NAME
			  AND kcu.REFERENCED_TABLE_NAME IS NOT NULL
			  AND kcu.CONSTRAINT_NAME = (
			    SELECT MIN(k.CONSTRAINT_NAME) FROM information_schema.KEY_COLUMN_USAGE k
			    WHERE k.TABLE_SCHEMA = c.TABLE_SCHEMA AND k.TABLE_NAME = c.TABLE_NAME
			      AND k.COLUMN_NAME = c.COLUMN_NAME AND k.REFERENCED_TABLE_NAME IS NOT NULL
			  )
			WHERE c.TABLE_SCHEMA = DATABASE()
			  AND c.TABLE_NAME = ?
			ORDER BY c.ORDINAL_POSITION`,
			[tableName],
		);

		if (rows.length === 0) throw this.tableMissing(tableName);

		return rows.map((r) => {
			const isEnum = r.dataType === "enum" || r.dataType === "set";

			const dataTypeLabel = r.isJsonText
				? StandardizedDataType.json
				: standardizeMysqlDataTypeLabel(r.dataType, r.columnType);

			return {
				columnName: r.columnName,
				dataType: DATA_TYPE_OF_LABEL[dataTypeLabel],
				dataTypeLabel,
				isNullable: Boolean(r.isNullable),
				columnDefault: r.columnDefault ?? null,
				isPrimaryKey: Boolean(r.isPrimaryKey),
				isForeignKey: Boolean(r.isForeignKey),
				referencedTable: r.referencedTable ?? null,
				...(r.referencedSchema && { referencedSchema: r.referencedSchema }),
				referencedColumn: r.referencedColumn ?? null,
				enumValues: isEnum ? this.parseMysqlEnumValues(r.columnType) : null,
			};
		});
	}

	async alterColumn(params: AlterColumnParams): Promise<void> {
		const { tableName, columnName, columnType, isNullable, defaultValue, db } = params;

		await this.connect(db, async (conn) => {
			// MODIFY COLUMN rewrites the whole definition, so an AUTO_INCREMENT the column has is kept.
			const columns = await this.rows<{ name: string; EXTRA: string | null }>(
				conn,
				"SELECT COLUMN_NAME AS name, EXTRA FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
				[tableName],
			);

			if (!columns.length) throw this.tableMissing(tableName);
			const column = columns.find((c) => c.name === columnName);

			if (!column) throw this.columnMissing(tableName, columnName);

			const definition = this.columnDefinition(
				conn,
				tableName,
				{
					columnName,
					columnType,
					defaultValue: defaultValue ?? undefined,
					isNullable,
					isPrimaryKey: false,
					isUnique: false,
					isIdentity: column.EXTRA?.toLowerCase().includes("auto_increment") === true,
					isArray: false,
				},
				{ inlineKey: false, inlineUnique: false },
			);

			await this.execute(
				conn,
				`ALTER TABLE ${quoteMysqlIdent(tableName)} MODIFY COLUMN ${definition}`,
			);
		});
	}

	async getServerLogs({ db }: DbParams): Promise<ServerLogsResult> {
		return this.connect(db, async (conn) => {
			try {
				// UNIX_TIMESTAMP reads LOGGED independently of the session time zone.
				const rows = await this.rows<{
					epoch: string;
					THREAD_ID: number;
					PRIO: string;
					ERROR_CODE: string | null;
					SUBSYSTEM: string | null;
					DATA: string;
				}>(
					conn,
					`${SERVER_LOGS_MARKER} SELECT UNIX_TIMESTAMP(LOGGED) AS epoch, THREAD_ID, PRIO,
						ERROR_CODE, SUBSYSTEM, DATA
					FROM performance_schema.error_log ORDER BY LOGGED DESC LIMIT ${SERVER_LOGS_LIMIT}`,
				);

				return {
					available: true,
					source: "performance_schema.error_log",
					entries: newestEntries(
						rows.reverse().map((row) => ({
							ts: new Date(Number(row.epoch) * 1000).toISOString(),
							level: MYSQL_LOG_LEVELS[row.PRIO] ?? "info",
							rawLevel: row.PRIO,
							source: row.SUBSYSTEM ?? undefined,
							code: row.ERROR_CODE ?? undefined,
							message: row.DATA,
							detail: logDetail({ thread: row.THREAD_ID }),
						})),
					),
				};
			} catch (e) {
				const errno = (e as { errno?: number }).errno;

				if (errno === MYSQL_TABLE_ACCESS_DENIED) {
					return logsUnavailable(
						"Reading the server log needs: GRANT SELECT ON performance_schema.error_log TO <user>;",
					);
				}

				if (errno === MYSQL_NO_SUCH_TABLE) {
					return logsUnavailable(
						"The server keeps no error_log table. It needs MySQL 8.0.22 or later; MariaDB has no equivalent.",
					);
				}

				throw e;
			}
		});
	}

	protected async runStatement(conn: Connection, statement: string) {
		// The prepared protocol refuses some statements (CREATE FUNCTION, CREATE PROCEDURE, …);
		// those go through the text protocol instead.
		const [result, fields] = (await conn
			.execute(statement)
			.catch((error: unknown) =>
				error instanceof Error && "errno" in error && error.errno === MYSQL_UNSUPPORTED_PS
					? conn.query(statement)
					: Promise.reject(error),
			)) as [RowDataPacket[] | ResultSetHeader, FieldPacket[]];

		if (!Array.isArray(result)) return { affected: result.affectedRows };

		return {
			columns: fields ? fields.map((f) => f.name) : Object.keys(result[0] ?? {}),
			rows: result as Record<string, unknown>[],
		};
	}

	/**
	 * InnoDB's row estimates. The connector has each session read them fresh, not from MySQL 8's
	 * cache.
	 */
	protected async tableEstimates(conn: Connection, tableName?: string) {
		const rows = await this.rows<{ tableName: string; estimate: number | null }>(
			conn,
			`SELECT table_name AS tableName, table_rows AS estimate
			FROM information_schema.tables
			WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE'
				${tableName === undefined ? "" : "AND table_name = ?"}
			ORDER BY table_name`,
			tableName === undefined ? [] : [tableName],
		);

		return rows.map((row) => ({
			tableName: row.tableName,
			estimate: Number(row.estimate ?? 0),
		}));
	}

	protected override isUncountable(e: unknown) {
		return MYSQL_UNREADABLE_TABLE.has((e as { errno?: number }).errno ?? 0);
	}

	protected async primaryKey(conn: Connection, tableName: string): Promise<string[]> {
		const rows = await this.rows<{ name: string }>(
			conn,
			`SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS
			 WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_KEY = 'PRI'
			 ORDER BY ORDINAL_POSITION`,
			[tableName],
		);

		return rows.map((row) => row.name);
	}

	protected async referencingKeys(conn: Connection, tableName: string) {
		const rows = await this.rows<{
			constraintName: string;
			table: string;
			column: string;
			referencedColumn: string;
		}>(
			conn,
			`SELECT CONSTRAINT_NAME AS constraintName, TABLE_NAME AS \`table\`, COLUMN_NAME AS \`column\`,
				REFERENCED_COLUMN_NAME AS referencedColumn
			FROM information_schema.KEY_COLUMN_USAGE
			WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME = ?
			ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION`,
			[tableName],
		);

		return groupKeyColumns(rows);
	}

	protected async columnNames(conn: Connection, tableName: string) {
		const rows = await this.rows<{ name: string }>(
			conn,
			"SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
			[tableName],
		);

		return rows.length ? rows.map((row) => row.name) : undefined;
	}

	protected override dropIndexSql(index: IndexInfoSchemaType, tableName: string) {
		return `DROP INDEX ${quoteMysqlIdent(index.indexName)} ON ${quoteMysqlIdent(tableName)}`;
	}

	protected override indexError(e: Error) {
		const { errno } = e as { errno?: number };

		if (errno === MYSQL_DUP_KEYNAME) return { status: 409 };

		if (
			errno === MYSQL_DROP_INDEX_FK ||
			(errno !== undefined && MYSQL_CANNOT_INDEX.has(errno))
		)
			return { status: 400 };

		return undefined;
	}

	protected async listIndexes(
		conn: Connection,
		tableName: string,
	): Promise<IndexInfoSchemaType[]> {
		// SELECT *, because EXPRESSION (a functional key part) exists only on MySQL 8.0.13+ and TiDB.
		const rows = await this.rows<RowDataPacket>(
			conn,
			`SELECT * FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY INDEX_NAME, SEQ_IN_INDEX`,
			[tableName],
		);

		const byName = new Map<
			string,
			{ index: IndexInfoSchemaType; parts: string[]; hasExpression: boolean }
		>();

		for (const row of rows) {
			const indexName = String(row.INDEX_NAME);

			const entry = byName.get(indexName) ?? {
				index: {
					indexName,
					columns: [],
					isUnique: Number(row.NON_UNIQUE) === 0,
					method: row.INDEX_TYPE ? String(row.INDEX_TYPE).toLowerCase() : null,
					kind:
						indexName === "PRIMARY"
							? "primary"
							: Number(row.NON_UNIQUE) === 0
								? "unique-constraint"
								: "index",
					definition: null,
				},
				parts: [],
				hasExpression: false,
			};

			byName.set(indexName, entry);

			const expression: string | null = row.EXPRESSION ?? null;

			if (row.COLUMN_NAME === null && expression !== null) {
				entry.index.columns.push(expression);
				entry.parts.push(`(${expression})${row.COLLATION === "D" ? " DESC" : ""}`);
				entry.hasExpression = true;
			} else {
				entry.index.columns.push(String(row.COLUMN_NAME));
				entry.parts.push(
					`${quoteMysqlIdent(String(row.COLUMN_NAME))}${row.SUB_PART === null ? "" : `(${row.SUB_PART})`}${row.COLLATION === "D" ? " DESC" : ""}`,
				);
			}
		}

		return [...byName.values()]
			.map(({ index, parts, hasExpression }) => ({
				...index,
				// MySQL has no stored CREATE INDEX text; this rebuilds it from the catalog rows.
				definition: !hasExpression
					? null
					: `CREATE ${index.isUnique ? "UNIQUE " : ""}INDEX ${quoteMysqlIdent(index.indexName)} ON ${quoteMysqlIdent(tableName)} (${parts.join(", ")})`,
			}))
			.sort(
				(a, b) =>
					Number(b.kind === "primary") - Number(a.kind === "primary") ||
					(a.indexName < b.indexName ? -1 : 1),
			);
	}

	private parseMysqlEnumValues(columnType: string): string[] | null {
		const match = columnType.match(/^(?:enum|set)\((.+)\)$/i);

		if (!match?.[1]) return null;

		return match[1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""));
	}
}
