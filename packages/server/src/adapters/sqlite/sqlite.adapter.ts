import {
	type BulkInsertResult,
	type ColumnInfoSchemaType,
	type ConnectionInfoSchemaType,
	DATA_TYPE_OF_LABEL,
	type DatabaseInfoSchemaType,
	type DatabaseSchemaType,
	type FieldDataType,
	type IndexInfoSchemaType,
	isAutoIncrement,
	isSerialType,
} from "@db-studio/shared/types";
import type { Value } from "@libsql/client";
import type {
	AddColumnParams,
	AlterColumnParams,
	BulkInsertRecordsParams,
	CreateIndexParams,
	DeleteColumnParams,
	DeleteRecordParams,
	DropIndexParams,
	RenameColumnParams,
	TableParams,
	UpdateRecordsParams,
} from "@/adapters/adapter.interface.js";
import { type DriverErrorClass, NO_STATEMENT_MESSAGE } from "@/adapters/base.adapter.js";
import { bulkInserted } from "@/adapters/bulk-insert.js";
import {
	type InlineConstraints,
	type ReferencingKey,
	ONE_STATEMENT_MESSAGE,
	SqlAdapter,
	safeNumber,
	type TableEstimate,
	TRANSACTION_STATEMENT_MESSAGE,
} from "@/adapters/sql.adapter.js";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";
import { serialized } from "@/serialized.js";
import {
	SqliteAuthRefused,
	type SqliteClient,
	type SqlParam,
	type SqlResult,
	type SqlStatement,
} from "@/sqlite-client.js";
import {
	hasMultipleStatements,
	indexKeyParts,
	isTransactionControl,
	quoteSqliteIdent,
	recreateTableWithColumn,
	sqliteFilters,
	sqliteKeyset,
	standardizeSqliteDataTypeLabel,
} from "./sqlite.query-builder.js";

interface TableInfoRow {
	cid: number;
	name: string;
	type: string;
	notnull: number;
	dflt_value: string | null;
	pk: number;
}

interface FkRow {
	id: number;
	seq: number;
	table: string;
	from: string;
	/** null when the constraint references the parent's primary key implicitly */
	to: string | null;
	on_update: string;
	on_delete: string;
}

interface IndexKeyRow {
	indexName: string;
	isUnique: number;
	/** c: CREATE INDEX, u: UNIQUE constraint, pk: PRIMARY KEY */
	origin: string;
	partial: number;
	sql: string | null;
	seqno: number;
	/** -2 marks an expression key, which has no column name */
	cid: number;
	columnName: string | null;
}

/**
 * `column` names no table SQLite or D1 keeps for itself (sqlite_sequence, D1's _cf_KV), which
 * the table list and the foreign keys leave out.
 */
const listedTable = (column: string) =>
	`${column} NOT LIKE 'sqlite_%' AND ${column} NOT GLOB '_cf_*'`;

const toSqliteValue = (value: unknown): SqlParam => {
	if (value === null || value === undefined) return null;

	if (typeof value === "boolean") return value ? 1 : 0;

	if (typeof value === "string" || typeof value === "number" || typeof value === "bigint")
		return value;

	if (value instanceof Date) return value.toISOString();

	return JSON.stringify(value);
};

const stmt = (sql: string, values: unknown[] = []): SqlStatement => ({
	sql,
	args: values.map(toSqliteValue),
});

// The client runs in intMode "bigint" so integers past 2^53 don't throw; JSON can't carry
// bigint or ArrayBuffer, and the export writer renders Buffers as hex.
const fromSqliteValue = (value: Value): string | number | Buffer | null => {
	if (typeof value === "bigint") return safeNumber(value.toString());

	if (value instanceof ArrayBuffer) return Buffer.from(value);

	return value;
};

const toRows = <T = Record<string, unknown>>({ columns, rows }: SqlResult): T[] =>
	rows.map(
		(row) => Object.fromEntries(columns.map((col, i) => [col, fromSqliteValue(row[i])])) as T,
	);

export class SqliteAdapter extends SqlAdapter<SqliteClient> {
	// alterColumn reads the column list and then rebuilds the table from it; a column added
	// between the two would be dropped by the rebuild, so column changes to one database run
	// one at a time. Keyed by client: tabs can work with two databases at once.
	private schemaChanges = new WeakMap<SqliteClient, ReturnType<typeof serialized>>();

	protected override classifyDriverError(e: Error): DriverErrorClass | undefined {
		if (e instanceof SqliteAuthRefused) return { status: 503 };

		// Matched by message, the part a local file, a libSQL server and D1 share: libSQL prefixes
		// "SQLITE_CONSTRAINT: " and D1 appends ": SQLITE_CONSTRAINT" to "UNIQUE constraint failed".
		// A STRICT column refusing a value's type is SQLITE_CONSTRAINT too, but an invalid value.
		if (/cannot store \S+ value in \S+ column|datatype mismatch/.test(e.message))
			return { status: 400 };

		if (e.message.includes("constraint failed")) return { status: 409 };

		// A column ADD or DROP COLUMN cannot change: a key, UNIQUE or NOT NULL column without a
		// default to add; a key, UNIQUE or indexed column, or one a view or trigger uses, to drop.
		if (/Cannot add a |cannot drop |after drop column/.test(e.message)) return { status: 400 };

		// Dropped, renamed, or a stale URL after switching databases.
		if (e.message.includes("no such table")) return { status: 404 };

		// A record naming a column the table lacks or generates, or a write to a view.
		if (/has no column named|generated column|because it is a view/.test(e.message))
			return { status: 400 };

		return undefined;
	}

	private serializeSchemaChange<T>(change: (client: SqliteClient) => Promise<T>): Promise<T> {
		return this.connect("", (client) => {
			let queued = this.schemaChanges.get(client);

			if (!queued) this.schemaChanges.set(client, (queued = serialized()));

			return queued(() => change(client));
		});
	}

	protected readonly quoteIdentifier = quoteSqliteIdent;
	protected readonly engine = "sqlite";
	protected readonly placeholder = () => "?";
	protected readonly filterDialect = sqliteFilters;
	protected readonly paging = sqliteKeyset;
	// Views have none, but requireTable admits only tables, and a WITHOUT ROWID table always has
	// a primary key.
	protected override readonly rowIdNames = ["rowid", "_rowid_", "oid"];

	protected async connect<T>(_db: string, work: (client: SqliteClient) => Promise<T>) {
		return work(await connector("sqlite").client());
	}

	protected async rows<T = Record<string, unknown>>(
		client: SqliteClient,
		sql: string,
		values: unknown[] = [],
	) {
		return toRows<T>(await client.execute(stmt(sql, values)));
	}

	protected async execute(client: SqliteClient, sql: string, values: unknown[] = []) {
		return (await client.execute(stmt(sql, values))).rowsAffected;
	}

	protected override prepareQuery(query: string) {
		const statement = super.prepareQuery(query);

		if (isTransactionControl(statement))
			throw new HTTPException(400, { message: TRANSACTION_STATEMENT_MESSAGE });

		if (hasMultipleStatements(statement))
			throw new HTTPException(400, { message: ONE_STATEMENT_MESSAGE });

		return statement;
	}

	/** Matched by message, which a local file, a libSQL server and D1 share. */
	/**
	 * SQLITE_ERROR is a mistake SQLite found in the statement; a failure outside it (a locked, full
	 * or unreadable file) has a code of its own. D1 names the code at the end of its message.
	 */
	protected override queryError(e: Error) {
		// SAFETY: the field is optional; libSQL sets it on every error SQLite raises.
		const { code } = e as { code?: string };

		// What SQLite answers a query of only a comment.
		if (code === "SQLITE_UNKNOWN_0") return { status: 400, message: NO_STATEMENT_MESSAGE };

		return code === "SQLITE_ERROR" ||
			/: SQLITE_ERROR\b|syntax error|incomplete input|unrecognized token|no such (table|column|function)|has no column named|ambiguous column name/.test(
				e.message,
			)
			? { status: 400 }
			: undefined;
	}

	protected async runStatement(client: SqliteClient, statement: string) {
		const result = await client.execute(statement);

		// Statements that return rows report their columns even when no row matches.
		return result.columns.length > 0
			? { columns: result.columns, rows: toRows(result) }
			: { affected: result.rowsAffected };
	}

	protected isFkViolation(e: unknown) {
		return e instanceof Error && e.message.includes("FOREIGN KEY constraint failed");
	}

	async getDatabasesList(): Promise<DatabaseInfoSchemaType[]> {
		const { name, size } = await this.connect("", (client) => client.info());

		return [{ name, size, owner: "", encoding: "UTF-8" }];
	}

	async getCurrentDatabase(): Promise<DatabaseSchemaType> {
		return { db: (await this.connect("", (client) => client.info())).name };
	}

	async getDatabaseConnectionInfo(): Promise<ConnectionInfoSchemaType> {
		const { name, version } = await this.connect("", (client) => client.info());

		return {
			host: null,
			port: null,
			user: "",
			database: name,
			version,
			active_connections: 1,
			max_connections: 1,
		};
	}

	/** SQLite keeps no row estimates, so every table is counted, and one table has none to read. */
	protected async tableEstimates(client: SqliteClient, tableName?: string) {
		if (tableName !== undefined) return [];

		return this.rows<TableEstimate>(
			client,
			`SELECT name AS tableName FROM sqlite_master
				WHERE type='table' AND ${listedTable("name")}
				ORDER BY name`,
		);
	}

	/** One round trip for every count; matters against a remote server. */
	protected override async exactCounts(client: SqliteClient, tables: TableEstimate[]) {
		const counts = await client.batch(
			tables.map((t) => `SELECT COUNT(*) as count FROM ${quoteSqliteIdent(t.tableName)}`),
			"read",
		);

		return counts.map((result) => Number(toRows<{ count: number }>(result)[0]?.count ?? 0));
	}

	/** A serial type is no SQLite type name; INTEGER gives the column integer affinity. */
	protected columnType(
		_client: SqliteClient,
		{ columnType }: Pick<FieldDataType, "columnType">,
	) {
		return isSerialType(columnType) ? "INTEGER" : columnType;
	}

	/** Only a key can count up, below; another auto-increment column is a plain INTEGER. */
	protected autoIncrementSql() {
		return "";
	}

	protected override columnDefinition(
		client: SqliteClient,
		tableName: string,
		field: FieldDataType,
		inline: InlineConstraints,
	) {
		// AUTOINCREMENT exists only as INTEGER PRIMARY KEY AUTOINCREMENT, the rowid's alias.
		if (inline.inlineKey && isAutoIncrement(field))
			return `${quoteSqliteIdent(field.columnName)} INTEGER PRIMARY KEY AUTOINCREMENT`;

		return super.columnDefinition(client, tableName, field, inline);
	}

	/** SQLite matches table names without case. */
	protected override async otherTablesReferencing(client: SqliteClient, tableName: string) {
		return (await this.referencingKeys(client, tableName)).filter(
			(fk) => fk.table.toLowerCase() !== tableName.toLowerCase(),
		);
	}

	async getTableSchema({ tableName, db }: TableParams): Promise<string> {
		const [row] = await this.connect(db, (client) =>
			this.rows<{ sql: string }>(
				client,
				`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`,
				[tableName],
			),
		);

		if (!row) throw this.tableMissing(tableName);

		return row.sql;
	}

	async getTableColumns({ tableName, db }: TableParams): Promise<ColumnInfoSchemaType[]> {
		return this.connect(db, async (client) => {
			const columns = await this.tableInfo(client, tableName);

			if (!columns.length) throw this.tableMissing(tableName);

			const fks = await this.rows<FkRow>(
				client,
				`PRAGMA foreign_key_list(${quoteSqliteIdent(tableName)})`,
			);

			const fkMap = new Map<string, { table: string; column: string | null }>();

			// A key that names no columns references the parent's primary key, column for column.
			for (const fk of fks)
				fkMap.set(fk.from, {
					table: fk.table,
					column: fk.to ?? (await this.primaryKey(client, fk.table))[fk.seq] ?? null,
				});

			return columns.map((col) => {
				const fk = fkMap.get(col.name);
				const dataTypeLabel = standardizeSqliteDataTypeLabel(col.type);

				return {
					columnName: col.name,
					dataType: DATA_TYPE_OF_LABEL[dataTypeLabel],
					dataTypeLabel,
					isNullable: col.notnull === 0 && col.pk === 0,
					columnDefault: col.dflt_value,
					isPrimaryKey: col.pk > 0,
					isForeignKey: fkMap.has(col.name),
					referencedTable: fk?.table ?? null,
					referencedColumn: fk?.column ?? null,
					enumValues: null,
				};
			});
		});
	}

	override async addColumn(params: AddColumnParams): Promise<void> {
		if (params.isPrimaryKey || isAutoIncrement(params))
			throw new HTTPException(400, {
				message: `SQLite cannot add ${params.isPrimaryKey ? "a PRIMARY KEY" : "an auto-increment"} column to an existing table. Add the column without it, or recreate the table.`,
			});

		return this.serializeSchemaChange(() => super.addColumn(params));
	}

	override deleteColumn(params: DeleteColumnParams): Promise<void> {
		return this.serializeSchemaChange(() => super.deleteColumn(params));
	}

	async alterColumn(params: AlterColumnParams): Promise<void> {
		return this.serializeSchemaChange(async (client) => {
			const { tableName, columnName, columnType, isNullable, defaultValue } = params;

			const colInfo = await this.tableInfo(client, tableName);

			if (!colInfo.length) throw this.tableMissing(tableName);
			const target = colInfo.find((c) => c.name === columnName);

			if (!target) throw this.columnMissing(tableName, columnName);

			// SQLite has no ALTER COLUMN, so the table is recreated from its own CREATE TABLE.
			// Rebuilding it from PRAGMA output instead would drop UNIQUE, CHECK, COLLATE,
			// AUTOINCREMENT and generated columns, which the PRAGMAs do not report.
			const tempName = `${tableName}_alter_${Date.now()}`;

			const [table] = await this.rows<{ sql: string }>(
				client,
				`SELECT sql FROM sqlite_master WHERE type='table' AND name=?`,
				[tableName],
			);

			const type = this.columnType(client, { columnType });

			const createTemp = recreateTableWithColumn(table?.sql ?? "", tempName, columnName, {
				type,
				notNull: !isNullable && !target.pk,
				defaultValue: this.defaultExpression(client, defaultValue, type),
			});

			if (!createTemp) {
				throw new HTTPException(400, {
					message: `Cannot edit columns of "${tableName}": its definition could not be read`,
				});
			}

			// Generated columns are absent from table_info and are computed again on insert.
			const colNames = colInfo.map((c) => quoteSqliteIdent(c.name)).join(", ");
			// Copying rows sets the AUTOINCREMENT counter to the highest id copied; carry the old
			// one over so ids of rows deleted earlier are never handed out again.
			const literal = (value: string) => `'${value.replaceAll("'", "''")}'`;

			const keepSequence = /\bAUTOINCREMENT\b/i.test(createTemp)
				? [
						`DELETE FROM sqlite_sequence WHERE name = ${literal(tempName)}`,
						`INSERT INTO sqlite_sequence (name, seq) SELECT ${literal(tempName)}, seq FROM sqlite_sequence WHERE name = ${literal(tableName)}`,
					]
				: [];

			const existingIndexes = await this.rows<{ sql: string }>(
				client,
				`SELECT sql FROM sqlite_master WHERE type='index' AND tbl_name=? AND sql IS NOT NULL`,
				[tableName],
			);

			const existingTriggers = await this.rows<{ sql: string }>(
				client,
				`SELECT sql FROM sqlite_master WHERE type='trigger' AND tbl_name=?`,
				[tableName],
			);

			// DROP TABLE runs an implicit DELETE, which fires the foreign key actions of every
			// table that references this one, including itself: the new table's self-references
			// point at the old name until the RENAME.
			const referencedBy = [
				...new Set((await this.referencingKeys(client, tableName)).map((fk) => fk.table)),
			];

			if (referencedBy.length && !client.canSuspendForeignKeys)
				throw new HTTPException(400, {
					message: `This database always enforces foreign keys, so changing a column of a table that ${referencedBy.map((t) => `"${t}"`).join(", ")} ${referencedBy.length === 1 ? "references" : "reference"} would delete or block their rows`,
				});

			await client.rebuildTable([
				createTemp,
				`INSERT INTO ${quoteSqliteIdent(tempName)} (${colNames}) SELECT ${colNames} FROM ${quoteSqliteIdent(tableName)}`,
				...keepSequence,
				`DROP TABLE ${quoteSqliteIdent(tableName)}`,
				`ALTER TABLE ${quoteSqliteIdent(tempName)} RENAME TO ${quoteSqliteIdent(tableName)}`,
				...existingIndexes.map(({ sql }) => sql),
				...existingTriggers.map(({ sql }) => sql),
			]);
		});
	}

	// Serialized with column changes: alterColumn rebuilds the table from the columns it read.
	override renameColumn(params: RenameColumnParams): Promise<void> {
		return this.serializeSchemaChange(() => super.renameColumn(params));
	}

	async updateRecords({
		tableName,
		db,
		primaryKeys: keyColumns,
		updates,
	}: UpdateRecordsParams): Promise<{ updatedCount: number }> {
		const groups = this.groupUpdatesByKey(updates, keyColumns);

		const where = keyColumns.map((column) => `${quoteSqliteIdent(column)} = ?`).join(" AND ");

		return this.connect(db, async (client) => {
			this.assertWholeKey(await this.primaryKey(client, tableName), keyColumns);

			// A batch is one transaction, and the guard after each UPDATE fails it with an integer
			// overflow when that UPDATE matched no row, rolling back every earlier UPDATE. RAISE()
			// would name the row but only works inside a trigger.
			const statements = groups.flatMap(({ keyValues, rowUpdates }) => [
				stmt(
					`UPDATE ${quoteSqliteIdent(tableName)} SET ${rowUpdates.map((u) => `${quoteSqliteIdent(u.columnName)} = ?`).join(", ")} WHERE ${where}`,
					[...rowUpdates.map((u) => u.value), ...keyValues],
				),
				"SELECT CASE WHEN changes() = 0 THEN abs(-9223372036854775808) END",
			]);

			try {
				const results = await client.batch(statements, "write");

				return {
					updatedCount: results.reduce(
						(total, result, i) => (i % 2 === 0 ? total + result.rowsAffected : total),
						0,
					),
				};
			} catch (e) {
				if (!(e instanceof Error && e.message.includes("integer overflow"))) throw e;

				const found = await client.batch(
					groups.map(({ keyValues }) =>
						stmt(
							`SELECT 1 FROM ${quoteSqliteIdent(tableName)} WHERE ${where} LIMIT 1`,
							keyValues,
						),
					),
					"read",
				);

				const missing = groups.find((_, i) => found[i].rows.length === 0);

				if (!missing) throw e;
				throw this.recordMissing(tableName, keyColumns, missing.keyValues);
			}
		});
	}

	/**
	 * Deletes the rows and, children first, every row that references them through any chain
	 * of foreign keys, in one write batch (one transaction). A foreign key cycle is not
	 * followed; rows it still references make the batch fail and roll back instead of leaving
	 * orphans.
	 */
	async forceDeleteRecords({
		tableName,
		primaryKeys,
		db,
	}: DeleteRecordParams): Promise<{ deletedCount: number }> {
		const pkValues = primaryKeys.map((pk) => pk.value);

		return this.connect(db, async (client) => {
			const pkColumn = this.deleteKeyColumn(
				await this.primaryKey(client, tableName),
				primaryKeys,
			);

			const rootPredicate = `${quoteSqliteIdent(pkColumn)} IN (${pkValues.map(() => "?").join(", ")})`;
			const fksByParent = await this.foreignKeysByParent(client);
			const deletes: SqlStatement[] = [];

			const plan = async (table: string, predicate: string, path: string[]) => {
				for (const fk of fksByParent.get(table.toLowerCase()) ?? []) {
					if (path.includes(fk.table)) continue;

					const childPredicate = `(${fk.columns.map(quoteSqliteIdent).join(", ")}) IN (SELECT ${fk.referencedColumns.map(quoteSqliteIdent).join(", ")} FROM ${quoteSqliteIdent(table)} WHERE ${predicate})`;
					await plan(fk.table, childPredicate, [...path, fk.table]);
				}

				deletes.push(
					stmt(`DELETE FROM ${quoteSqliteIdent(table)} WHERE ${predicate}`, pkValues),
				);
			};

			await plan(tableName, rootPredicate, [tableName]);

			try {
				const results = await client.batch(deletes, "write");

				return { deletedCount: results.reduce((sum, r) => sum + r.rowsAffected, 0) };
			} catch (e) {
				if (this.isFkViolation(e))
					throw new HTTPException(409, {
						message: `Cannot force delete from "${tableName}": rows are still referenced through a foreign key cycle`,
					});
				throw e;
			}
		});
	}

	/** One write batch, SQLite's only transaction. */
	override async bulkInsertRecords({
		tableName,
		records,
		db,
	}: BulkInsertRecordsParams): Promise<BulkInsertResult> {
		await this.connect(db, async (client) => {
			const insert = await this.inserter(client, tableName);

			const statements = await Promise.all(
				records.map(async (record) => {
					const { sql, values } = await insert(record);

					return stmt(sql, values);
				}),
			);

			try {
				await client.batch(statements, "write");
			} catch (error) {
				if (error instanceof Error && "statementIndex" in error) {
					throw this.recordInsertFailure(error, Number(error.statementIndex));
				}

				throw error;
			}
		});

		return bulkInserted(records.length);
	}

	/**
	 * The columns of the table `tableName`, as PRAGMA table_info reports them; none when there is
	 * no such table. The name matches without case, as SQLite matches table names.
	 */
	private tableInfo(client: SqliteClient, tableName: string) {
		return this.rows<TableInfoRow>(
			client,
			"SELECT c.* FROM sqlite_master m JOIN pragma_table_info(m.name) c WHERE m.type = 'table' AND m.name = ? COLLATE NOCASE ORDER BY c.cid",
			[tableName],
		);
	}

	protected async columnNames(client: SqliteClient, tableName: string) {
		const rows = await this.tableInfo(client, tableName);

		return rows.length ? rows.map((row) => row.name) : undefined;
	}

	// Serialized with column changes: alterColumn rebuilds the table from the indexes it read.
	override createIndex(params: CreateIndexParams): Promise<void> {
		return this.serializeSchemaChange(() => super.createIndex(params));
	}

	override dropIndex(params: DropIndexParams): Promise<void> {
		return this.serializeSchemaChange(() => super.dropIndex(params));
	}

	protected override indexError(e: Error) {
		// Indexes share one namespace with tables, so either can already hold the name.
		if (/already exists|there is already/.test(e.message)) return { status: 409 };

		if (e.message.includes("reserved for internal use")) return { status: 400 };

		return undefined;
	}

	protected async listIndexes(
		client: SqliteClient,
		tableName: string,
	): Promise<IndexInfoSchemaType[]> {
		// A rowid table's INTEGER PRIMARY KEY is the rowid itself, so it has no index to list.
		const rows = await this.rows<IndexKeyRow>(
			client,
			`SELECT il.name AS indexName, il."unique" AS isUnique, il.origin, il.partial, m.sql,
				xi.seqno, xi.cid, xi.name AS columnName
			 FROM pragma_index_list(?) il
			 JOIN pragma_index_xinfo(il.name) xi ON xi.key = 1
			 LEFT JOIN sqlite_master m ON m.type = 'index' AND m.name = il.name
			 ORDER BY il.origin = 'pk' DESC, il.name, xi.seqno`,
			[tableName],
		);

		const byName = new Map<string, IndexInfoSchemaType>();

		for (const row of rows) {
			const index = byName.get(row.indexName) ?? {
				indexName: row.indexName,
				columns: [],
				isUnique: row.isUnique === 1,
				method: null,
				kind:
					row.origin === "pk" ? "primary" : row.origin === "u" ? "unique-constraint" : "index",
				definition: row.partial === 1 ? row.sql : null,
			};

			byName.set(row.indexName, index);

			if (row.columnName !== null) {
				index.columns.push(row.columnName);
			} else {
				index.columns.push(indexKeyParts(row.sql ?? "")[row.seqno] ?? "");
				index.definition = row.sql;
			}
		}

		return [...byName.values()];
	}

	protected async primaryKey(client: SqliteClient, tableName: string) {
		return (await this.tableInfo(client, tableName))
			.filter((c) => c.pk > 0)
			.sort((a, b) => a.pk - b.pk)
			.map((c) => c.name);
	}

	/**
	 * Every foreign key in the database, keyed by the lowercased name of the table it
	 * references: SQLite matches the names without case. A key that names no columns
	 * references the parent's primary key.
	 */
	private async foreignKeysByParent(
		client: SqliteClient,
	): Promise<Map<string, ReferencingKey[]>> {
		const rows = await this.rows<{
			child: string;
			id: number;
			parent: string;
			from: string;
			to: string | null;
		}>(
			client,
			`SELECT m.name AS child, f.id, f."table" AS parent, f."from", f."to"
			FROM sqlite_master m JOIN pragma_foreign_key_list(m.name) f
			WHERE m.type = 'table' AND ${listedTable("m.name")}
			ORDER BY m.name, f.id, f.seq`,
		);

		const constraints = new Map<
			string,
			{ parent: string; fk: ReferencingKey; to: (string | null)[] }
		>();

		for (const row of rows) {
			const key = `${row.child}\u0000${row.id}`;

			const entry = constraints.get(key) ?? {
				parent: row.parent,
				fk: { constraintName: "", table: row.child, columns: [], referencedColumns: [] },
				to: [],
			};

			entry.fk.columns.push(row.from);
			entry.to.push(row.to);
			constraints.set(key, entry);
		}

		const byParent = new Map<string, ReferencingKey[]>();

		for (const { parent, fk, to } of constraints.values()) {
			fk.referencedColumns = to.every((column) => column !== null)
				? to
				: await this.primaryKey(client, parent);
			fk.constraintName = `fk_${fk.table}_${fk.columns.join("_")}_${parent}_${fk.referencedColumns.join("_")}`;
			const id = parent.toLowerCase();
			byParent.set(id, [...(byParent.get(id) ?? []), fk]);
		}

		return byParent;
	}

	protected async referencingKeys(client: SqliteClient, tableName: string) {
		return (await this.foreignKeysByParent(client)).get(tableName.toLowerCase()) ?? [];
	}
}
