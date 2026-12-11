import type {
	AlterColumnParamsSchemaType,
	ColumnInfoSchemaType,
	ConnectionInfoSchemaType,
	CreateIndexParamsSchemaType,
	DatabaseInfoSchemaType,
	DatabaseSchemaType,
	DeleteTableParams,
	FieldDataType,
	IndexInfoSchemaType,
	RenameTableParamsSchemaType,
	RoutineInfoSchemaType,
	ServerLogsResult,
} from "@db-studio/shared/types";
import { connectionInfoSchema, isSerialType } from "@db-studio/shared/types";
import type { DatabaseError, Pool as PgPool, QueryResult } from "pg";
import type { DbParams, TableParams } from "@/adapters/adapter.interface.js";
import {
	type DriverErrorClass,
	EXACT_COUNT_LIMIT,
	probeOnce,
	READ_ONLY_MESSAGE,
} from "@/adapters/base.adapter.js";
import { logsUnavailable, newestEntries, SERVER_LOGS_MARKER } from "@/adapters/server-logs.js";
import {
	fullForeignKeyName,
	listedOrTyped,
	type ReferencingKey,
	SqlAdapter,
	sqlStateStatus,
	type TableEstimate,
	type TransactionControl,
	transactionStatements,
} from "@/adapters/sql.adapter.js";
import type { ServerAddress } from "@/connection-url.js";
import { pgUserSchema } from "@/connectors/pg.js";
import { loadedDriver } from "@/drivers.js";
import { connector } from "@/open-connections.js";
import { pgConnectionFailureCode } from "./pg.errors.js";
import { type PgLogFormat, parsePgLog } from "./pg.log-parser.js";
import {
	pgFilters,
	pgKeyset,
	pgPlaceholder,
	qualifiedTable,
	quotePgIdent,
	schemaOf,
	mapPostgresToDataType,
	standardizeDataTypeLabel,
} from "./pg.query-builder.js";

/** A pool, or one connection checked out of it for a transaction. */
type PgQueryable = Pick<PgPool, "query">;

/** A PostgreSQL server error; it carries the SQLSTATE `code`. */
const isPgError = (error: unknown): error is DatabaseError =>
	error instanceof loadedDriver("pg").DatabaseError;

/** Bytes read from the end of the log file; enough for several hundred entries. */
const LOG_TAIL_BYTES = 1024 * 1024;

export class PgAdapter extends SqlAdapter<PgQueryable> {
	/** CockroachDB speaks the PostgreSQL protocol but has no pg_database_size(). */
	private supportsDatabaseSize = probeOnce(async (conn: PgQueryable) => {
		const [row] = await this.rows<{ supported: boolean }>(
			conn,
			`SELECT to_regprocedure('pg_database_size(name)') IS NOT NULL AS "supported"`,
		);

		return row?.supported === true;
	});

	protected readonly quoteIdentifier = quotePgIdent;
	protected readonly engine = "pg";
	protected readonly placeholder = pgPlaceholder;
	protected readonly filterDialect = pgFilters;
	protected readonly paging = pgKeyset;

	protected async connect<T>(db: string, work: (conn: PgQueryable) => Promise<T>) {
		return work(await connector("pg").pool(db));
	}

	protected async rows<T>(conn: PgQueryable, sql: string, values: unknown[] = []) {
		return (await conn.query(sql, values)).rows as T[];
	}

	protected async execute(conn: PgQueryable, sql: string, values: unknown[] = []) {
		return (await conn.query(sql, values)).rowCount ?? 0;
	}

	/**
	 * One connection checked out of the pool: `pool.query` may hand each statement a different
	 * one, so BEGIN, the writes and ROLLBACK could land apart.
	 */
	protected override async session<T>(
		db: string,
		work: (conn: PgQueryable, control: TransactionControl) => Promise<T>,
	) {
		const client = await (await connector("pg").pool(db)).connect();

		try {
			return await work(
				client,
				transactionStatements((sql) => client.query(sql)),
			);
		} finally {
			client.release();
		}
	}

	protected isFkViolation(e: unknown) {
		return isPgError(e) && e.code === "23503";
	}

	/**
	 * An array goes to an array column as is, which node-postgres sends as an array literal;
	 * any other object or array is sent as JSON text, as a JSON column takes it.
	 */
	protected override async writeTarget(
		conn: PgQueryable,
		tableName: string,
		schemaName: string | undefined,
	) {
		const [primaryKey, arrayColumns] = await Promise.all([
			this.primaryKey(conn, tableName, schemaName),
			this.rows<{ name: string }>(
				conn,
				`SELECT column_name AS name FROM information_schema.columns
				 WHERE table_name = $1 AND table_schema = ${schemaOf("$1", "$2")} AND data_type = 'ARRAY'`,
				[tableName, schemaName ?? null],
			),
		]);

		const arrays = new Set(arrayColumns.map((c) => c.name));

		return {
			primaryKey,
			bindValue: (column: string, value: unknown, bind: (value: unknown) => string) =>
				bind(
					value !== null &&
						typeof value === "object" &&
						!(Array.isArray(value) && arrays.has(column))
						? JSON.stringify(value)
						: value,
				),
		};
	}

	protected override tableRef(tableName: string, schemaName?: string) {
		return qualifiedTable(tableName, schemaName);
	}

	protected override classifyDriverError(e: Error): DriverErrorClass | undefined {
		// A connect or pool checkout timeout and a dropped socket are plain errors.
		if (!isPgError(e)) return pgConnectionFailureCode(e.message) ? { status: 503 } : undefined;

		if (e.code === "25006") return { status: 403, message: READ_ONLY_MESSAGE };

		// The connected role lacks a privilege, or a row-level security policy refused the row.
		if (e.code === "42501") return { status: 403 };

		// undefined_table: dropped, renamed, or a stale URL after switching databases.
		if (e.code === "42P01") return { status: 404 };

		// invalid_catalog_name: the database was dropped while open, or a stale ?db= names it.
		if (e.code === "3D000") return { status: 404 };

		const status = sqlStateStatus(e.code);

		return status ? { status } : undefined;
	}

	/** Class 42 (syntax error, missing table or column), but for 42501, a permission refusal. */
	protected override queryError(e: Error) {
		return isPgError(e) && e.code?.startsWith("42") && e.code !== "42501"
			? { status: 400 }
			: undefined;
	}

	/**
	 * SELECT * omits CockroachDB's hidden rowid primary key, so the key columns are selected by
	 * name too. ctid is a reserved system column name, so no user column hides it.
	 */
	protected override async pageSource(
		conn: PgQueryable,
		tableName: string,
		schemaName: string | undefined,
	) {
		const keys = await this.primaryKey(conn, tableName, schemaName);
		const columns = ["*", ...keys.map(quotePgIdent)].join(", ");

		return keys.length ? { keys, columns } : { keys, columns, rowId: "ctid" };
	}

	protected override async pageTotal(
		conn: PgQueryable,
		tableName: string,
		schemaName: string | undefined,
		filterWhere: string,
		filterValues: unknown[],
	) {
		if (filterWhere)
			return super.pageTotal(conn, tableName, schemaName, filterWhere, filterValues);

		const table = qualifiedTable(tableName, schemaName);

		// The COUNT(*) subquery only runs when the CASE reaches it.
		const [row] = await this.rows<{ total: string; estimated: boolean }>(
			conn,
			`SELECT CASE WHEN reltuples >= $1 THEN reltuples::bigint
					ELSE (SELECT COUNT(*) FROM ${table}) END as total,
				reltuples >= $1 as estimated
			FROM pg_catalog.pg_class WHERE oid = $2::regclass`,
			[EXACT_COUNT_LIMIT, table],
		);

		return { total: Number(row?.total), estimated: row?.estimated === true };
	}

	async getDatabasesList(): Promise<DatabaseInfoSchemaType[]> {
		return this.connect("", async (conn) => {
			const size = (await this.supportsDatabaseSize(conn))
				? "pg_size_pretty(pg_database_size(d.datname))"
				: "'unknown'";

			return this.rows<DatabaseInfoSchemaType>(
				conn,
				`SELECT
					d.datname as name,
					${size} as size,
					pg_catalog.pg_get_userbyid(d.datdba) as owner,
					pg_encoding_to_char(d.encoding) as encoding
				FROM pg_catalog.pg_database d
				WHERE d.datistemplate = false
					AND (d.datname NOT IN ('postgres', 'rdsadmin') OR d.datname = current_database())
				ORDER BY d.datname`,
			);
		});
	}

	async getCurrentDatabase(): Promise<DatabaseSchemaType> {
		const [current] = await this.connect("", (conn) =>
			this.rows<DatabaseSchemaType>(conn, "SELECT current_database() AS db"),
		);

		return current;
	}

	async getDatabaseConnectionInfo(server: ServerAddress): Promise<ConnectionInfoSchemaType> {
		const [info] = await this.connect("", (conn) =>
			this.rows<Record<string, unknown>>(
				conn,
				`SELECT
					version() AS version,
					current_database() AS database,
					current_user AS user,
					(SELECT count(*) FROM pg_stat_activity WHERE datname = current_database()) AS active_connections,
					(SELECT setting::int FROM pg_settings WHERE name = 'max_connections') AS max_connections`,
			),
		);

		return connectionInfoSchema.parse({ ...info, ...server });
	}

	async getRoutines({ db }: DbParams): Promise<RoutineInfoSchemaType[]> {
		return this.connect(db, (conn) =>
			this.rows<RoutineInfoSchemaType>(
				conn,
				`SELECT p.proname AS "routineName",
				n.nspname AS "schemaName",
				CASE p.prokind WHEN 'p' THEN 'procedure' ELSE 'function' END AS "routineType",
				pg_get_function_identity_arguments(p.oid) AS signature,
				CASE WHEN p.prokind = 'p' THEN NULL ELSE pg_get_function_result(p.oid) END AS "returnType",
				l.lanname AS language,
				pg_get_functiondef(p.oid) AS definition
			FROM pg_catalog.pg_proc p
			JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
			JOIN pg_catalog.pg_language l ON l.oid = p.prolang
			WHERE p.prokind IN ('f', 'p')
				AND ${pgUserSchema("n.nspname")}
				-- Functions an extension installed (pgcrypto, PostGIS, …) are not the user's routines.
				AND NOT EXISTS (
					SELECT 1 FROM pg_catalog.pg_depend d
					WHERE d.classid = 'pg_catalog.pg_proc'::regclass
						AND d.objid = p.oid
						AND d.deptype = 'e'
				)
			ORDER BY n.nspname, p.proname, signature`,
			),
		);
	}

	/**
	 * reltuples is the planner's row estimate, which autovacuum keeps current; it is -1 (0
	 * before PostgreSQL 14) for a table never analyzed. Without `schemaName`, `tableName`
	 * resolves through search_path.
	 */
	protected tableEstimates(conn: PgQueryable, tableName?: string, schemaName?: string) {
		return this.rows<TableEstimate>(
			conn,
			`SELECT t.table_schema as "schemaName", t.table_name as "tableName", c.reltuples as "estimate"
			FROM information_schema.tables t
			JOIN pg_catalog.pg_namespace n ON n.nspname = t.table_schema
			JOIN pg_catalog.pg_class c ON c.relnamespace = n.oid AND c.relname = t.table_name
			WHERE t.table_type = 'BASE TABLE'
				AND ${pgUserSchema("t.table_schema")}
				${tableName === undefined ? "" : "AND c.oid = to_regclass($1)"}
			ORDER BY t.table_schema, t.table_name`,
			tableName === undefined ? [] : [qualifiedTable(tableName, schemaName)],
		);
	}

	protected columnType(_conn: PgQueryable, { columnType, isArray }: FieldDataType) {
		return isArray ? `${columnType}[]` : columnType;
	}

	/** A serial type numbers its column itself. */
	protected autoIncrementSql(_tableName: string, { columnType }: FieldDataType) {
		return isSerialType(columnType) ? "" : "GENERATED ALWAYS AS IDENTITY";
	}

	protected override readonly foreignKeyName = fullForeignKeyName;

	/**
	 * Compared by schema too: without `schemaName` the table resolves through search_path, and a
	 * same-named table of another schema that references it is not a self-reference.
	 */
	protected override async otherTablesReferencing(
		conn: PgQueryable,
		tableName: string,
		schemaName?: string,
	) {
		const [own] = await this.rows<{ schema: string }>(
			conn,
			`SELECT n.nspname AS "schema" FROM pg_catalog.pg_class c
			 JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace WHERE c.oid = $1::regclass`,
			[qualifiedTable(tableName, schemaName)],
		);

		return (await this.referencingKeys(conn, tableName, schemaName)).filter(
			(fk) => fk.table !== tableName || fk.schema !== own?.schema,
		);
	}

	protected override async dropTable(
		conn: PgQueryable,
		{ tableName, schemaName, cascade }: DeleteTableParams,
	) {
		await this.execute(
			conn,
			`DROP TABLE ${qualifiedTable(tableName, schemaName)} ${cascade ? "CASCADE" : "RESTRICT"}`,
		);
	}

	/** A view or another object depends on the table. */
	protected override isDropRefused(e: unknown) {
		return isPgError(e) && e.code === "2BP01";
	}

	/** The new name must be free in the table's own schema, so a bare name resolves first. */
	override async renameTable(params: RenameTableParamsSchemaType): Promise<void> {
		if (params.schemaName) return super.renameTable(params);

		const [row] = await this.connect(params.db, (conn) =>
			this.rows<{ schema: string | null }>(conn, `SELECT ${schemaOf("$1", "$2")} AS schema`, [
				params.tableName,
				null,
			]),
		);

		return super.renameTable({ ...params, schemaName: row?.schema ?? undefined });
	}

	/** The table's DDL, each part as PostgreSQL itself writes it. */
	async getTableSchema({ tableName, schemaName, db }: TableParams): Promise<string> {
		return this.transaction(db, async (conn) => {
			const [table] = await this.rows<{ oid: number }>(
				conn,
				"SELECT oid FROM pg_catalog.pg_class WHERE oid = to_regclass($1) AND relkind IN ('r', 'p')",
				[qualifiedTable(tableName, schemaName)],
			);

			if (!table) throw this.tableMissing(tableName);

			// With only pg_catalog on search_path, PostgreSQL writes every other name with its schema,
			// as pg_dump does, so the text runs on any search_path. CockroachDB ignores it for
			// regclass text, so the table's own name is qualified explicitly.
			await this.execute(conn, "SET LOCAL search_path TO pg_catalog");

			const [ddl] = await this.rows<{
				name: string;
				columns: string[];
				constraints: string[];
				indexes: string[];
			}>(
				conn,
				`SELECT (
						SELECT format('%I.%I', n.nspname, c.relname)
						FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
						WHERE c.oid = $1::oid
					) AS name,
					ARRAY(
						SELECT format('%I %s', a.attname, format_type(a.atttypid, a.atttypmod))
							|| CASE WHEN a.attnotnull THEN ' not null' ELSE '' END
							|| COALESCE(' default ' || pg_get_expr(d.adbin, d.adrelid), '')
						FROM pg_attribute a
						LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum AND a.attgenerated = ''
						WHERE a.attrelid = $1::oid AND a.attnum > 0 AND NOT a.attisdropped
						ORDER BY a.attnum
					) AS columns,
					ARRAY(
						SELECT format('constraint %I %s', conname, pg_get_constraintdef(oid))
						FROM pg_constraint WHERE conrelid = $1::oid AND contype IN ('p', 'u', 'f')
						ORDER BY contype, conname
					) AS constraints,
					ARRAY(
						SELECT pg_get_indexdef(i.indexrelid) FROM pg_index i
						WHERE i.indrelid = $1::oid AND NOT EXISTS (
							SELECT 1 FROM pg_constraint c WHERE c.conindid = i.indexrelid AND c.contype IN ('p', 'u')
						)
						ORDER BY i.indexrelid
					) AS indexes`,
				[table.oid],
			);

			return [
				`create table ${ddl.name} (`,
				[...ddl.columns, ...ddl.constraints].map((line) => `  ${line}`).join(",\n"),
				") tablespace pg_default;",
				...ddl.indexes.flatMap((index) => ["", `${index};`]),
			].join("\n");
		});
	}

	async getTableColumns({
		tableName,
		db,
		schemaName,
	}: TableParams): Promise<ColumnInfoSchemaType[]> {
		// Keys come from pg_constraint, which pairs each foreign key column with the column it
		// references; a column in several foreign keys shows the first by name.
		const rows = await this.connect(db, (conn) =>
			this.rows<{
				columnName: string;
				dataType: string;
				isNullable: boolean;
				columnDefault: string | null;
				isPrimaryKey: boolean;
				isForeignKey: boolean;
				referencedSchema: string | null;
				referencedTable: string | null;
				referencedColumn: string | null;
				enumValues: string[] | string | null;
			}>(
				conn,
				`WITH target AS (
					SELECT s.name, to_regclass(quote_ident(s.name) || '.' || quote_ident($1::text)) AS oid
					FROM (SELECT ${schemaOf("$1", "$2")} AS name) s
				)
				SELECT c.column_name AS "columnName", c.data_type AS "dataType",
					c.is_nullable = 'YES' AS "isNullable", c.column_default AS "columnDefault",
					EXISTS (
						SELECT 1 FROM pg_constraint con
						JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = ANY(con.conkey)
						WHERE con.contype = 'p' AND con.conrelid = target.oid AND a.attname = c.column_name
					) AS "isPrimaryKey",
					fk.table IS NOT NULL AS "isForeignKey",
					fk.schema AS "referencedSchema", fk.table AS "referencedTable", fk.column AS "referencedColumn",
					CASE WHEN c.data_type = 'USER-DEFINED' THEN (
						SELECT array_agg(e.enumlabel ORDER BY e.enumsortorder)
						FROM pg_type t
						JOIN pg_namespace tn ON tn.oid = t.typnamespace
						JOIN pg_enum e ON e.enumtypid = t.oid
						WHERE t.typname = c.udt_name AND tn.nspname = c.udt_schema
					) END AS "enumValues"
				FROM target
				JOIN information_schema.columns c ON c.table_schema = target.name AND c.table_name = $1
				LEFT JOIN LATERAL (
					SELECT rn.nspname AS "schema", rt.relname AS "table", ra.attname AS "column"
					FROM pg_constraint con
					CROSS JOIN unnest(con.conkey, con.confkey) AS k(attnum, refnum)
					JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k.attnum
					JOIN pg_class rt ON rt.oid = con.confrelid
					JOIN pg_namespace rn ON rn.oid = rt.relnamespace
					JOIN pg_attribute ra ON ra.attrelid = con.confrelid AND ra.attnum = k.refnum
					WHERE con.contype = 'f' AND con.conrelid = target.oid AND a.attname = c.column_name
					ORDER BY con.conname
					LIMIT 1
				) fk ON true
				ORDER BY c.ordinal_position`,
				[tableName, schemaName ?? null],
			),
		);

		if (rows.length === 0) throw this.tableMissing(tableName);

		return rows.map((r) => {
			let parsedEnumValues: string[] | null = null;

			if (r.enumValues) {
				if (Array.isArray(r.enumValues)) {
					parsedEnumValues = r.enumValues;
				} else if (typeof r.enumValues === "string") {
					parsedEnumValues = r.enumValues.replace(/[{}]/g, "").split(",").filter(Boolean);
				}
			}

			return {
				columnName: r.columnName,
				...listedOrTyped(
					parsedEnumValues,
					mapPostgresToDataType(r.dataType),
					standardizeDataTypeLabel(r.dataType),
				),
				isNullable: r.isNullable,
				columnDefault: r.columnDefault,
				isPrimaryKey: r.isPrimaryKey,
				isForeignKey: r.isForeignKey,
				referencedTable: r.referencedTable,
				...(r.referencedSchema && { referencedSchema: r.referencedSchema }),
				referencedColumn: r.referencedColumn,
			};
		});
	}

	async alterColumn(params: AlterColumnParamsSchemaType): Promise<void> {
		const { tableName, schemaName, columnName, columnType, isNullable, defaultValue, db } =
			params;

		const table = qualifiedTable(tableName, schemaName);

		const column = `ALTER TABLE ${table} ALTER COLUMN ${quotePgIdent(columnName)}`;
		const value = defaultValue?.trim();

		await this.transaction(db, async (conn) => {
			await this.requireColumn(conn, tableName, columnName, schemaName);
			await this.execute(conn, `${column} TYPE ${columnType}`);
			await this.execute(conn, `${column} ${isNullable ? "DROP" : "SET"} NOT NULL`);
			await this.execute(
				conn,
				value ? `${column} SET DEFAULT ${value}` : `${column} DROP DEFAULT`,
			);
		});
	}

	async getServerLogs({ db }: DbParams): Promise<ServerLogsResult> {
		return this.connect(db, async (conn) => {
			try {
				const [settings] = await this.rows<{
					collector: string;
					destination: string;
					offset: string;
				}>(
					conn,
					`${SERVER_LOGS_MARKER} SELECT current_setting('logging_collector') AS collector,
						current_setting('log_destination') AS destination,
						EXTRACT(EPOCH FROM (now() AT TIME ZONE current_setting('log_timezone'))
							- (now() AT TIME ZONE 'UTC')) / 60 AS offset`,
				);

				if (settings.collector !== "on") {
					return logsUnavailable(
						"logging_collector is off, so PostgreSQL writes its log to stderr, outside the database. Turn it on to read the log here.",
					);
				}

				// jsonlog and csvlog carry the SQLSTATE and backend type that stderr leaves out.
				const destinations = settings.destination.split(",").map((d) => d.trim());

				const format: PgLogFormat =
					(["jsonlog", "csvlog"] as const).find((f) => destinations.includes(f)) ?? "stderr";

				const [file] = await this.rows<{ path: string | null; size: string | null }>(
					conn,
					`${SERVER_LOGS_MARKER} SELECT path, (pg_stat_file(path)).size AS size
						FROM pg_current_logfile($1) AS path`,
					[format],
				);

				if (!file.path || file.size === null) {
					return logsUnavailable("PostgreSQL has not opened a log file yet.");
				}

				const size = Number(file.size);
				const offset = Math.max(0, size - LOG_TAIL_BYTES);

				const [chunk] = await this.rows<{ data: Buffer }>(
					conn,
					`${SERVER_LOGS_MARKER} SELECT pg_read_binary_file($1, $2, $3) AS data`,
					[file.path, offset, size - offset],
				);

				return {
					available: true,
					source: `${file.path} (${format})`,
					entries: newestEntries(
						parsePgLog(chunk.data.toString("utf8"), format, {
							logUtcOffsetMinutes: Number(settings.offset),
							truncatedStart: offset > 0,
						}),
					),
				};
			} catch (e) {
				if (isPgError(e) && e.code === "42501") {
					return logsUnavailable(
						"Reading the server log needs superuser, or: GRANT pg_monitor, pg_read_server_files TO <user>;",
					);
				}

				throw e;
			}
		});
	}

	protected async runStatement(conn: PgQueryable, statement: string) {
		// node-postgres answers a script with an array of results, one per statement, though its
		// types say otherwise; like psql, the runner shows the last.
		const results: QueryResult[] = [await conn.query(statement)].flat();
		const result = results[results.length - 1];

		// A statement that returns rows reports its columns even when no row matches.
		return result.fields.length
			? { columns: result.fields.map((f) => f.name), rows: result.rows }
			: { affected: result.rowCount ?? undefined };
	}

	/** A table with no columns still has a row here, with a NULL column. */
	protected async columnNames(conn: PgQueryable, tableName: string, schemaName?: string) {
		const rows = await this.rows<{ name: string | null }>(
			conn,
			`SELECT c.column_name AS name FROM information_schema.tables t
			 LEFT JOIN information_schema.columns c ON c.table_schema = t.table_schema AND c.table_name = t.table_name
			 WHERE t.table_name = $1 AND t.table_schema = ${schemaOf("$1", "$2")}
			 ORDER BY c.ordinal_position`,
			[tableName, schemaName ?? null],
		);

		return rows.length
			? rows.flatMap((row) => (row.name === null ? [] : [row.name]))
			: undefined;
	}

	protected override createIndexSql({
		tableName,
		schemaName,
		indexName,
		columns,
		isUnique,
		method = "btree",
	}: CreateIndexParamsSchemaType) {
		return `CREATE ${isUnique ? "UNIQUE " : ""}INDEX ${quotePgIdent(indexName)} ON ${qualifiedTable(tableName, schemaName)} USING ${method} (${columns.map(quotePgIdent).join(", ")})`;
	}

	/**
	 * Qualified, because a bare name would resolve through search_path and could hit a
	 * same-named index that belongs to another schema's table.
	 */
	protected override dropIndexSql(index: IndexInfoSchemaType & { schemaName?: string }) {
		return `DROP INDEX ${quotePgIdent(index.schemaName ?? "")}.${quotePgIdent(index.indexName)}`;
	}

	protected override indexError(e: Error) {
		const code = (e as { code?: string }).code;

		// 42P07: the name is taken.
		if (code === "42P07") return { status: 409 };

		// 0A000 and 42704: the method cannot index these columns (hash on two columns, gin on a
		// type with no operator class).
		if (code === "0A000" || code === "42704") return { status: 400 };

		return undefined;
	}

	protected listIndexes(conn: PgQueryable, tableName: string, schemaName: string | undefined) {
		return this.rows<IndexInfoSchemaType & { schemaName: string }>(
			conn,
			`SELECT
				ic.relname AS "indexName",
				n.nspname AS "schemaName",
				ARRAY(
					SELECT COALESCE(a.attname::text, pg_get_indexdef(i.indexrelid, k, true))
					FROM generate_series(1, i.indnkeyatts) AS k
					LEFT JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[k - 1] AND a.attnum > 0
					ORDER BY k
				) AS "columns",
				i.indisunique AS "isUnique",
				am.amname AS "method",
				CASE
					WHEN i.indisprimary THEN 'primary'
					WHEN EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid AND con.contype IN ('u', 'x')) THEN 'unique-constraint'
					ELSE 'index'
				END AS "kind",
				CASE WHEN i.indpred IS NOT NULL OR i.indexprs IS NOT NULL THEN pg_get_indexdef(i.indexrelid) END AS "definition"
			 FROM pg_index i
			 JOIN pg_class ic ON ic.oid = i.indexrelid
			 JOIN pg_namespace n ON n.oid = ic.relnamespace
			 JOIN pg_am am ON am.oid = ic.relam
			 WHERE i.indrelid = $1::regclass
			 ORDER BY i.indisprimary DESC, ic.relname`,
			[qualifiedTable(tableName, schemaName)],
		);
	}

	protected async primaryKey(conn: PgQueryable, tableName: string, schemaName?: string) {
		const rows = await this.rows<{ column_name: string }>(
			conn,
			`SELECT a.attname as column_name
			 FROM pg_index i
			 JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
			 WHERE i.indrelid = $1::regclass AND i.indisprimary
			 ORDER BY array_position(i.indkey, a.attnum)`,
			[qualifiedTable(tableName, schemaName)],
		);

		return rows.map((row) => row.column_name);
	}

	protected async referencingKeys(
		conn: PgQueryable,
		tableName: string,
		schemaName?: string,
	): Promise<ReferencingKey[]> {
		const columnsOf = (relation: string, keys: string) =>
			`ARRAY(SELECT a.attname::text FROM unnest(c.${keys}) WITH ORDINALITY AS k(attnum, position)
				JOIN pg_attribute a ON a.attrelid = c.${relation} AND a.attnum = k.attnum ORDER BY k.position)`;

		return this.rows<ReferencingKey>(
			conn,
			`SELECT c.conname AS "constraintName", n.nspname AS "schema", t.relname AS "table",
				${columnsOf("conrelid", "conkey")} AS "columns",
				${columnsOf("confrelid", "confkey")} AS "referencedColumns"
			 FROM pg_constraint c
			 JOIN pg_class t ON t.oid = c.conrelid
			 JOIN pg_namespace n ON n.oid = t.relnamespace
			 WHERE c.contype = 'f' AND c.confrelid = $1::regclass
			 ORDER BY n.nspname, t.relname, c.conname`,
			[qualifiedTable(tableName, schemaName)],
		);
	}
}
