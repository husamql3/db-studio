import { COMPOSITE_KEY_DELETE_REASON } from "@db-studio/shared/constants";
import {
	type CellValue,
	type BulkInsertResult,
	type ColumnInfoSchemaType,
	type CreateTableSchemaType,
	DATABASE_ENGINES,
	type DatabaseSchemaType,
	type DatabaseTypeSchema,
	DataTypes,
	type DeleteRecordResult,
	type DeleteTableResult,
	type ExecuteQueryResult,
	type FieldDataType,
	type ForeignKeyDataType,
	type IndexInfoSchemaType,
	isAutoIncrement,
	type RelatedRecord,
	StandardizedDataType,
	type TableDataResultSchemaType,
	type TableInfoSchemaType,
} from "@db-studio/shared/types";
import type {
	AddColumnParams,
	AlterColumnParams,
	AddRecordParams,
	BulkInsertRecordsParams,
	CreateIndexParams,
	CreateTableParams,
	DeleteColumnParams,
	DeleteRecordParams,
	DeleteTableParams,
	DropIndexParams,
	GetTableDataParams,
	QueryParams,
	RenameColumnParams,
	RenameTableParams,
	TableParams,
	UpdateRecordsParams,
} from "@/adapters/adapter.interface.js";
import {
	answering,
	assertForeignKeys,
	BaseAdapter,
	type DriverErrorClass,
	EXACT_COUNT_LIMIT,
	notImplemented,
	type StatementResult,
} from "@/adapters/base.adapter.js";
import { bulkInserted } from "@/adapters/bulk-insert.js";
import {
	buildFilterConditions,
	createBinds,
	type FilterDialect,
	whereSql,
} from "@/adapters/sql-filters.js";
import {
	type KeysetDialect,
	keysetOrderBy,
	keysetCursorValues,
	keysetPage,
	keysetPredicate,
	offsetOf,
	offsetOrderBy,
	offsetPage,
	orderTerms,
} from "@/adapters/sql-pagination.js";
import { HTTPException } from "@/http-exception.js";

type NormalizedRow = Record<string, CellValue>;

/** SQLSTATE classes, a code's first two characters, that answer with another status than 500. */
const STATUS_BY_SQLSTATE_CLASS = new Map([
	["08", 503], // connection exception
	["22", 400], // data exception: invalid date, text in a number column, value too long
	["23", 409], // integrity constraint violation: foreign key, unique, not null, check
	["2B", 409], // dependent objects still exist: a view or constraint uses what a DROP removes
]);

/** The status a driver error's SQLSTATE class answers with, on the engines that report one. */
export const sqlStateStatus = (sqlState: string | undefined) =>
	STATUS_BY_SQLSTATE_CLASS.get(sqlState?.slice(0, 2) ?? "");

type Bind = (value: unknown) => string;

/** How a write puts a value into `column`: the SQL for it, binding through `bind`. */
export type BindValue = (column: string, value: unknown, bind: Bind) => string;

/**
 * A column limited to a list of values (a PostgreSQL enum, an MSSQL CHECK ... IN list) is an enum
 * to the grid and to the schema view alike, whatever type stores it.
 */
export const listedOrTyped = (
	enumValues: string[] | null,
	dataType: DataTypes,
	dataTypeLabel: StandardizedDataType,
) =>
	enumValues
		? { dataType: DataTypes.enum, dataTypeLabel: StandardizedDataType.enum, enumValues }
		: { dataType, dataTypeLabel, enumValues };

/**
 * A JSON object or array, which a driver will not bind as a value. A Date or Buffer read from
 * a row, as force delete binds them, is not one: the driver binds it as is.
 */
export const isJsonObject = (value: unknown): value is object =>
	value !== null &&
	typeof value === "object" &&
	!(value instanceof Date) &&
	!Buffer.isBuffer(value);

/**
 * The key of a table and how its values bind, from its columns, for a driver that takes
 * neither JSON objects nor the grid's "true"/"false" for a boolean column: JSON as text, and
 * the boolean as 1 or 0.
 */
export const flagOrJsonTarget = (columns: ColumnInfoSchemaType[]) => {
	const booleans = new Set(
		columns.flatMap((c) => (c.dataType === DataTypes.boolean ? [c.columnName] : [])),
	);

	const bindValue: BindValue = (column, value, bind) => {
		if (isJsonObject(value)) return bind(JSON.stringify(value));

		if (booleans.has(column) && typeof value === "string")
			return bind(value === "true" ? 1 : 0);

		return bind(value);
	};

	return {
		primaryKey: columns.flatMap((c) => (c.isPrimaryKey ? [c.columnName] : [])),
		bindValue,
	};
};

/** A foreign key that references a table. Composite keys keep their columns in order. */
export interface ReferencingKey {
	constraintName: string;
	/** The referencing table, with its schema on an engine that has several. */
	table: string;
	schema?: string;
	columns: string[];
	referencedColumns: string[];
}

/** The query runner's refusal of a script, for the engines that cannot run one. */
export const ONE_STATEMENT_MESSAGE =
	"The query runner runs one statement at a time. Run each statement separately.";

/** The query runner's refusal of BEGIN and the like, for the engines that cannot hold one open. */
export const TRANSACTION_STATEMENT_MESSAGE =
	"Transaction statements (BEGIN, COMMIT, ROLLBACK, SAVEPOINT, RELEASE) are not supported in the query runner: each query runs on its own connection, so a transaction cannot span queries.";

/**
 * Integer text as a number when a double holds it exactly; anything else unchanged. Drivers
 * hand wide integers over as text or bigint so no digit is lost on the way to JSON.
 */
export const safeNumber = <T>(value: T): T | number => {
	if (typeof value !== "string" || !/^[+-]?\d+$/.test(value)) return value;
	const number = Number(value);

	return Number.isSafeInteger(number) ? number : value;
};

/** The name a page selects its row id under, apart from any column of the table. */
const PAGE_ROW_ID = "__db_studio_row_id";

/** The foreign key name PostgreSQL and MySQL tables get: every column it joins. */
export const fullForeignKeyName = (tableName: string, fk: ForeignKeyDataType) =>
	`fk_${tableName}_${fk.columnName}_${fk.referencedTable}_${fk.referencedColumn}`;

export type InlineConstraints = { inlineKey: boolean; inlineUnique: boolean };

/** Rows shown per foreign key when a delete is refused. */
const RELATED_SAMPLE = 100;

type KeyColumnRow = Omit<ReferencingKey, "columns" | "referencedColumns"> & {
	column: string;
	referencedColumn: string;
	referencedTable?: string;
};

/** Foreign keys from catalog rows that name one key column each, in key order. */
export const groupKeyColumns = (rows: KeyColumnRow[]) => {
	const keys = new Map<string, ReferencingKey & { referencedTable?: string }>();

	for (const { column, referencedColumn, ...key } of rows) {
		const id = JSON.stringify([key.schema, key.table, key.constraintName]);
		const fk = keys.get(id) ?? { ...key, columns: [], referencedColumns: [] };

		fk.columns.push(column);
		fk.referencedColumns.push(referencedColumn);
		keys.set(id, fk);
	}

	return [...keys.values()];
};

/** A table of the list, with the row count the engine estimates for it, if it keeps one. */
export interface TableEstimate {
	schemaName?: string;
	tableName: string;
	estimate?: number;
}

/** What a page selects and orders by; see SqlAdapter.pageSource. */
export interface PageSource {
	/** The primary key, which gives every row one place after the requested sorts. */
	keys: string[];
	/** Without a key: the SQL of a row id SELECT * leaves out, which orders the rows instead. */
	rowId?: string;
	/** The select list, where SELECT * does not read every column the way the grid shows it. */
	columns?: string;
	/** The table's own filter dialect, where filters depend on its column types. */
	filters?: FilterDialect;
}

/** An index as an engine lists it; PostgreSQL adds the schema it lives in. */
type ListedIndex = IndexInfoSchemaType & { schemaName?: string };

export interface TransactionControl {
	begin(): Promise<void>;
	commit(): Promise<void>;
	rollback(): Promise<void>;
}

export const transactionStatements = <R>(
	run: (sql: string) => Promise<R>,
): TransactionControl => {
	const send = (sql: string) => async () => {
		await run(sql);
	};

	return { begin: send("BEGIN"), commit: send("COMMIT"), rollback: send("ROLLBACK") };
};

/**
 * `work` between BEGIN and COMMIT. A failure rolls back and is rethrown as it was: a rollback
 * that fails too, as on a connection already lost, does not take its place.
 */
export const runInTransaction = async <T>(
	{ begin, commit, rollback }: TransactionControl,
	work: () => Promise<T>,
): Promise<T> => {
	await begin();

	try {
		const result = await work();
		await commit();

		return result;
	} catch (error) {
		await rollback().catch(() => {});
		throw error;
	}
};

/**
 * A relational engine. Each one supplies its connection, quoting and catalog hooks; the
 * operations every engine does the same way are written once here.
 */
export abstract class SqlAdapter<Conn> extends BaseAdapter {
	protected abstract readonly engine: Exclude<
		DatabaseTypeSchema,
		"mongodb" | "redis" | "clickhouse"
	>;
	protected abstract readonly quoteIdentifier: (name: string) => string;
	/** The n-th bound value's placeholder, counting from 1. */
	protected abstract readonly placeholder: (position: number) => string;
	protected abstract readonly filterDialect: FilterDialect;
	/** How a page continues from the one before: after its cursor row, or by OFFSET. */
	protected abstract readonly paging: KeysetDialect | "offset";

	/**
	 * Delete requests carry one key column per row, so on a composite key they would match
	 * every row sharing that column's value. Refuse until the request addresses whole keys.
	 */
	protected assertDeletableKey(pkColumns: string[]): void {
		if (pkColumns.length > 1)
			throw new HTTPException(400, { message: COMPOSITE_KEY_DELETE_REASON });
	}

	/**
	 * An update matched on part of a primary key would write every row sharing those
	 * values, so the request must name every key column of the table.
	 */
	protected assertWholeKey(pkColumns: string[], keyColumns: string[]): void {
		const missing = pkColumns.filter((column) => !keyColumns.includes(column));

		if (missing.length > 0)
			throw new HTTPException(400, {
				message: `Updates must match on every primary key column; missing: ${missing.join(", ")}`,
			});
	}

	protected abstract connect<T>(db: string, work: (conn: Conn) => Promise<T>): Promise<T>;

	protected abstract rows<T = Record<string, unknown>>(
		conn: Conn,
		sql: string,
		values?: unknown[],
	): Promise<T[]>;

	/** Runs a statement that writes, and returns how many rows it changed. */
	protected abstract execute(conn: Conn, sql: string, values?: unknown[]): Promise<number>;

	/**
	 * One connection held for `work` and let go after, with its transaction control. SQLite has
	 * none to offer (D1 has no interactive transactions; a write batch is its only one), so it
	 * overrides every template that calls `transaction`: updateRecords, forceDeleteRecords and
	 * bulkInsertRecords. A new template that calls it needs a SQLite override too.
	 */
	protected session<T>(
		_db: string,
		_work: (conn: Conn, control: TransactionControl) => Promise<T>,
	): Promise<T> {
		return notImplemented("transactions");
	}

	protected transaction<T>(db: string, work: (conn: Conn) => Promise<T>): Promise<T> {
		return this.session(db, (conn, control) => runInTransaction(control, () => work(conn)));
	}

	/** The primary key columns of `tableName`, in key order. */
	protected abstract primaryKey(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<string[]>;

	/** The driver error of a delete that rows of another table still reference. */
	protected abstract isFkViolation(e: unknown): boolean;

	/**
	 * What a write to `tableName` needs: its primary key, and how a value binds into a column
	 * (where the engine converts values by the column's type).
	 */
	protected async writeTarget(
		conn: Conn,
		tableName: string,
		schemaName: string | undefined,
	): Promise<{ primaryKey: string[]; bindValue: BindValue }> {
		return {
			primaryKey: await this.primaryKey(conn, tableName, schemaName),
			bindValue: (_column, value, bind) => bind(value),
		};
	}

	/** The foreign keys that reference `tableName`, its own included. */
	protected abstract referencingKeys(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<ReferencingKey[]>;

	/** The type of `field` as the engine writes it. */
	protected abstract columnType(
		conn: Conn,
		field: Pick<FieldDataType, "columnType" | "isArray">,
	): string;

	/** What numbers an auto-increment column (see isAutoIncrement); "" where its type does. */
	protected abstract autoIncrementSql(tableName: string, field: FieldDataType): string;

	/** The DEFAULT expression for `value` in a column of `type`; null where there is none. */
	protected defaultSql(_conn: Conn, value: string, _type: string): string | null {
		return value;
	}

	/**
	 * A column as CREATE TABLE and ADD COLUMN write it: its type, then what numbers it or its
	 * DEFAULT, then NOT NULL, with PRIMARY KEY and UNIQUE where `inline` says (see
	 * `inlineConstraints`).
	 */
	protected columnDefinition(
		conn: Conn,
		tableName: string,
		field: FieldDataType,
		{ inlineKey, inlineUnique }: InlineConstraints,
	): string {
		const type = this.columnType(conn, field);

		const valueSql = () => {
			if (isAutoIncrement(field)) return this.autoIncrementSql(tableName, field);
			const value = field.defaultValue?.trim();
			const expression = value && this.defaultSql(conn, value, type);

			return expression ? `DEFAULT ${expression}` : "";
		};

		return [
			this.quoteIdentifier(field.columnName),
			type,
			valueSql(),
			!field.isNullable && !field.isPrimaryKey ? "NOT NULL" : "",
			inlineKey ? "PRIMARY KEY" : "",
			inlineUnique ? "UNIQUE" : "",
		]
			.filter(Boolean)
			.join(" ");
	}

	/** CREATE TABLE writes the key and UNIQUE as table constraints, after the columns. */
	protected readonly keysAsTableConstraints: boolean = false;

	/**
	 * Whether a column's key and UNIQUE go in its definition: always in ADD COLUMN; in CREATE
	 * TABLE (given its key columns, `createKey`) unless they are table constraints, and the key
	 * only when it is one column.
	 */
	private inlineConstraints(field: FieldDataType, createKey?: string[]): InlineConstraints {
		const inline = !(createKey && this.keysAsTableConstraints);

		return {
			inlineKey: inline && field.isPrimaryKey && (!createKey || createKey.length === 1),
			inlineUnique: inline && field.isUnique && !field.isPrimaryKey,
		};
	}

	private tableConstraints(fields: FieldDataType[], primaryKey: string[]): string[] {
		const q = this.quoteIdentifier;
		const key = `PRIMARY KEY (${primaryKey.map(q).join(", ")})`;

		if (!this.keysAsTableConstraints) return primaryKey.length > 1 ? [key] : [];

		return [
			...(primaryKey.length ? [key] : []),
			...fields.flatMap((field) =>
				field.isUnique && !field.isPrimaryKey ? [`UNIQUE (${q(field.columnName)})`] : [],
			),
		];
	}

	/** The name CREATE TABLE gives a foreign key, where the engine names them. */
	protected readonly foreignKeyName?: (tableName: string, fk: ForeignKeyDataType) => string;

	protected foreignKeyClause(tableName: string, fk: ForeignKeyDataType): string {
		const q = this.quoteIdentifier;
		const name = this.foreignKeyName?.(tableName, fk);

		return `${name ? `CONSTRAINT ${q(name)} ` : ""}FOREIGN KEY (${q(fk.columnName)}) REFERENCES ${this.tableRef(fk.referencedTable)} (${q(fk.referencedColumn)}) ON UPDATE ${fk.onUpdate} ON DELETE ${fk.onDelete}`;
	}

	/** What follows the column list, such as MySQL's storage engine. */
	protected readonly tableOptions: string = "";

	protected async runCreateTable(conn: Conn, sql: string, _tableData: CreateTableSchemaType) {
		await this.execute(conn, sql);
	}

	protected renameTableSql(
		tableName: string,
		newTableName: string,
		schemaName: string | undefined,
	): string {
		return `ALTER TABLE ${this.tableRef(tableName, schemaName)} RENAME TO ${this.quoteIdentifier(newTableName)}`;
	}

	protected renameColumnSql(
		tableName: string,
		columnName: string,
		newColumnName: string,
		schemaName: string | undefined,
	): string {
		const q = this.quoteIdentifier;

		return `ALTER TABLE ${this.tableRef(tableName, schemaName)} RENAME COLUMN ${q(columnName)} TO ${q(newColumnName)}`;
	}

	protected addColumnSql(definition: string): string {
		return `ADD COLUMN ${definition}`;
	}

	/** 404 for a missing table, 409 when the column exists. */
	async addColumn(params: AddColumnParams): Promise<void> {
		const { tableName, columnName, schemaName, db } = params;

		await this.connect(db, async (conn) => {
			this.assertColumnAbsent(
				await this.requireTable(conn, tableName, schemaName),
				tableName,
				columnName,
			);
			await this.execute(
				conn,
				`ALTER TABLE ${this.tableRef(tableName, schemaName)} ${this.addColumnSql(this.columnDefinition(conn, tableName, params, this.inlineConstraints(params)))}`,
			);
		});
	}

	/** 404 for a missing table or column. */
	async deleteColumn({
		tableName,
		schemaName,
		columnName,
		cascade,
		db,
	}: DeleteColumnParams): Promise<void> {
		await this.connect(db, async (conn) => {
			await this.requireColumn(conn, tableName, columnName, schemaName);
			const dropsDependents = cascade && DATABASE_ENGINES[this.engine].dropColumnCascade;

			await this.execute(
				conn,
				`ALTER TABLE ${this.tableRef(tableName, schemaName)} DROP COLUMN ${this.quoteIdentifier(columnName)}${dropsDependents ? " CASCADE" : ""}`,
			);
		});
	}

	/** 404 for a missing table, 409 when the new name is taken. */
	async renameTable({
		tableName,
		newTableName,
		schemaName,
		db,
	}: RenameTableParams): Promise<void> {
		this.assertDifferentTableName(tableName, newTableName);

		await this.connect(db, async (conn) => {
			await this.requireTable(conn, tableName, schemaName);

			if (await this.columnNames(conn, newTableName, schemaName))
				throw this.tableExists(newTableName);

			await this.execute(conn, this.renameTableSql(tableName, newTableName, schemaName));
		});
	}

	/**
	 * Sets the column's type, NOT NULL and DEFAULT in one transaction; 404 for a missing table
	 * or column.
	 */
	override async alterColumn({
		tableName,
		schemaName,
		columnName,
		columnType,
		isNullable,
		defaultValue,
		db,
	}: AlterColumnParams): Promise<void> {
		const column = `ALTER TABLE ${this.tableRef(tableName, schemaName)} ALTER COLUMN ${this.quoteIdentifier(columnName)}`;

		await this.transaction(db, async (conn) => {
			const type = this.columnType(conn, { columnType, isArray: false });
			const value = defaultValue?.trim();
			const expression = value && this.defaultSql(conn, value, type);

			await this.requireColumn(conn, tableName, columnName, schemaName);
			await this.execute(conn, `${column} TYPE ${type}`);
			await this.execute(conn, `${column} ${isNullable ? "DROP" : "SET"} NOT NULL`);
			await this.execute(
				conn,
				expression ? `${column} SET DEFAULT ${expression}` : `${column} DROP DEFAULT`,
			);
		});
	}

	/** 404 for a missing table or column, 409 when the new name is taken. */
	async renameColumn({
		tableName,
		schemaName,
		columnName,
		newColumnName,
		db,
	}: RenameColumnParams): Promise<void> {
		await this.connect(db, async (conn) => {
			this.assertColumnAbsent(
				await this.requireColumn(conn, tableName, columnName, schemaName),
				tableName,
				newColumnName,
			);
			await this.execute(
				conn,
				this.renameColumnSql(tableName, columnName, newColumnName, schemaName),
			);
		});
	}

	/** 409 when the name is taken. */
	async createTable({ tableData, db }: CreateTableParams): Promise<void> {
		const { tableName, fields, foreignKeys = [] } = tableData;
		assertForeignKeys(this.engine, foreignKeys);
		const primaryKey = fields.filter((f) => f.isPrimaryKey).map((f) => f.columnName);

		await this.connect(db, async (conn) => {
			if (await this.columnNames(conn, tableName)) throw this.tableExists(tableName);

			const definitions = [
				...fields.map((field) =>
					this.columnDefinition(
						conn,
						tableName,
						field,
						this.inlineConstraints(field, primaryKey),
					),
				),
				...this.tableConstraints(fields, primaryKey),
				...foreignKeys.map((fk) => this.foreignKeyClause(tableName, fk)),
			];

			await this.runCreateTable(
				conn,
				`CREATE TABLE ${this.tableRef(tableName)} (${definitions.join(", ")})${this.tableOptions}`,
				tableData,
			);
		});
	}

	/**
	 * Statements the table list counts its tables in, run at once. A query per table would
	 * queue behind a pool's connections and, with enough tables, wait past its connect timeout.
	 */
	protected readonly countStatements: number = 4;

	/**
	 * Every table of the list, in order, each with its row estimate where the engine keeps one;
	 * only `tableName` (of `schemaName`, where the engine has schemas) when given.
	 */
	protected abstract tableEstimates(
		conn: Conn,
		tableName?: string,
		schemaName?: string,
	): Promise<TableEstimate[]>;

	/** Exact row counts of `tables`, in order; undefined for a table that cannot be counted. */
	protected async exactCounts(
		conn: Conn,
		tables: TableEstimate[],
	): Promise<Array<number | undefined>> {
		const q = this.quoteIdentifier;
		const statements: string[][] = Array.from({ length: this.countStatements }, () => []);

		tables.forEach(({ tableName, schemaName }, i) => {
			statements[i % this.countStatements]?.push(
				`SELECT ${i} AS ${q("position")}, COUNT(*) AS ${q("total")} FROM ${this.tableRef(tableName, schemaName)}`,
			);
		});

		const results = await Promise.all(
			statements.flatMap((selects) =>
				selects.length
					? [
							this.rows<{ position: unknown; total: unknown }>(
								conn,
								selects.join(" UNION ALL "),
							),
						]
					: [],
			),
		);

		const counts: Array<number | undefined> = tables.map(() => undefined);

		for (const row of results.flat()) counts[Number(row.position)] = Number(row.total);

		return counts;
	}

	async getTablesList(db: DatabaseSchemaType["db"]): Promise<TableInfoSchemaType[]> {
		return this.connect(db, async (conn) => {
			const tables = await this.tableEstimates(conn);

			const counted = tables.filter(
				({ estimate }) => estimate === undefined || estimate < EXACT_COUNT_LIMIT,
			);

			const exact = counted.length ? await this.exactCounts(conn, counted) : [];
			const counts = new Map(counted.map((table, i) => [table, exact[i]]));

			return tables.map((table) => {
				const { estimate, ...name } = table;
				const count = counts.get(table);

				return count === undefined
					? { ...name, rowCount: Math.round(estimate ?? 0), rowCountEstimated: true }
					: { ...name, rowCount: count };
			});
		});
	}

	/**
	 * Rows matching the filters. Unfiltered, a table estimated at EXACT_COUNT_LIMIT rows or more
	 * reports that estimate: the total is fetched with every page.
	 */
	protected async pageTotal(
		conn: Conn,
		tableName: string,
		schemaName: string | undefined,
		filterWhere: string,
		filterValues: unknown[],
	): Promise<{ total: number; estimated: boolean }> {
		if (!filterWhere) {
			const [table] = await this.tableEstimates(conn, tableName, schemaName);
			const estimate = table?.estimate;

			if (estimate !== undefined && estimate >= EXACT_COUNT_LIMIT)
				return { total: estimate, estimated: true };
		}

		const [row] = await this.rows<{ total: unknown }>(
			conn,
			`SELECT COUNT(*) AS ${this.quoteIdentifier("total")} FROM ${this.tableRef(tableName, schemaName)} ${filterWhere}`,
			filterValues,
		);

		return { total: Number(row?.total ?? 0), estimated: false };
	}

	/**
	 * Names of a row id SELECT * leaves out, tried in order for a table without a key; a column
	 * of the same name hides one. With none left, such a table pages by OFFSET.
	 */
	protected readonly rowIdNames: string[] = [];

	/** What a page of `tableName` selects, and what gives every row one place in its order. */
	protected async pageSource(
		conn: Conn,
		tableName: string,
		schemaName: string | undefined,
	): Promise<PageSource> {
		const keys = await this.primaryKey(conn, tableName, schemaName);

		if (keys.length || !this.rowIdNames.length) return { keys };

		// A missing table has no key either, so it answers 404 here.
		const columns = (await this.requireTable(conn, tableName, schemaName)).map((column) =>
			column.toLowerCase(),
		);

		return { keys, rowId: this.rowIdNames.find((name) => !columns.includes(name)) };
	}

	/** A read's ORDER BY and limit: `take` rows after the first `offset`. */
	protected limitSql(orderBy: string, take: number, offset: number): string {
		return `${orderBy} LIMIT ${take}${offset ? ` OFFSET ${offset}` : ""}`;
	}

	/**
	 * A page in the order of the sorts and then the key or row id. With paging by keyset it
	 * continues after the cursor row; without a key or row id, ties in the sorts would repeat or
	 * skip rows at a page boundary, so such a table pages by OFFSET.
	 */
	async getTableData({
		tableName,
		schemaName,
		db,
		limit,
		direction = "asc",
		sort = [],
		order = "asc",
		cursor,
		filters = [],
	}: GetTableDataParams): Promise<TableDataResultSchemaType> {
		return this.connect(db, async (conn) => {
			const {
				keys,
				rowId,
				columns = "*",
				...source
			} = await this.pageSource(conn, tableName, schemaName);

			const q = this.quoteIdentifier;
			const { values, bind } = createBinds(this.placeholder);

			const filterConditions = buildFilterConditions(
				filters,
				bind,
				source.filters ?? this.filterDialect,
			);

			const filterWhere = whereSql(filterConditions);
			const filterValues = [...values];

			const terms = orderTerms(
				sort,
				order,
				rowId ? [{ column: PAGE_ROW_ID, sql: rowId }] : keys,
			);

			const select = `SELECT ${columns}${rowId ? `, ${rowId} AS ${q(PAGE_ROW_ID)}` : ""} FROM ${this.tableRef(tableName, schemaName)} t`;
			// Through the alias, the order reads the table's own column rather than one the select
			// list reads converted under its name, so an Oracle date sorts by value, not as text.
			const column = (name: string) => `t.${q(name)}`;
			const keyset = this.paging === "offset" ? undefined : this.paging;

			const read = async () => {
				if (!keyset || (!keys.length && !rowId)) {
					const offset = offsetOf(cursor);

					const orderBy = keyset
						? keysetOrderBy(terms, false, keyset, column)
						: offsetOrderBy(terms, column);

					const fetched = await this.rows<NormalizedRow>(
						conn,
						`${select} ${filterWhere} ${this.limitSql(orderBy, limit + 1, offset)}`,
						values,
					);

					return offsetPage(fetched, offset, limit);
				}

				const backward = direction === "desc";

				const cursorValues = cursor ? keysetCursorValues(cursor, terms) : undefined;

				const where = whereSql(
					cursorValues
						? [
								...filterConditions,
								keysetPredicate(terms, cursorValues, backward, bind, column),
							]
						: filterConditions,
				);

				const fetched = await this.rows<NormalizedRow>(
					conn,
					`${select} ${where} ${this.limitSql(keysetOrderBy(terms, backward, keyset, column), limit + 1, 0)}`,
					values,
				);

				return keysetPage(fetched, { limit, cursor, backward, terms });
			};

			const [{ total, estimated }, { rows, ...page }] = await Promise.all([
				this.pageTotal(conn, tableName, schemaName, filterWhere, filterValues),
				read(),
			]);

			return {
				data: rows
					.map((row) => {
						if (!rowId) return row;
						const { [PAGE_ROW_ID]: _rowId, ...rest } = row;

						return rest;
					})
					// A PostgreSQL table can have no columns; its rows have nothing to show.
					.filter((row) => Object.keys(row).length > 0),
				meta: { limit, total, ...(estimated && { totalEstimated: true }), ...page },
			};
		});
	}

	protected async rowCount(conn: Conn, tableName: string, schemaName?: string) {
		const [row] = await this.rows<{ total: unknown }>(
			conn,
			`SELECT COUNT(*) AS ${this.quoteIdentifier("total")} FROM ${this.tableRef(tableName, schemaName)}`,
		);

		return Number(row?.total ?? 0);
	}

	/** The foreign keys of other tables that reference `tableName`: its own go with it. */
	protected async otherTablesReferencing(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<ReferencingKey[]> {
		return (await this.referencingKeys(conn, tableName, schemaName)).filter(
			(fk) => fk.table !== tableName,
		);
	}

	/**
	 * `referencing` holds the foreign keys of other tables that reference it, left only when
	 * `cascade` is set.
	 */
	protected async dropTable(
		conn: Conn,
		{ tableName, schemaName }: DeleteTableParams,
		_referencing: ReferencingKey[],
	): Promise<void> {
		await this.execute(conn, `DROP TABLE ${this.tableRef(tableName, schemaName)}`);
	}

	/** The driver error of a DROP TABLE that another object still depends on. */
	protected isDropRefused(e: unknown): boolean {
		return this.isFkViolation(e);
	}

	/**
	 * Drops the table and reports the rows it held. Without `cascade`, a table other tables
	 * reference is kept, and the referencing rows are returned instead.
	 */
	async deleteTable(params: DeleteTableParams): Promise<DeleteTableResult> {
		const { tableName, schemaName, db, cascade } = params;

		return this.connect(db, async (conn) => {
			await this.requireTable(conn, tableName, schemaName);
			const deletedCount = await this.rowCount(conn, tableName, schemaName);
			const referencing = await this.otherTablesReferencing(conn, tableName, schemaName);

			const refused = async () => ({
				deletedCount: 0,
				fkViolation: true,
				relatedRecords: await this.rowsReferencingTable(conn, referencing),
			});

			if (!cascade && referencing.length) return refused();

			try {
				await this.dropTable(conn, params, referencing);
			} catch (e) {
				if (!this.isDropRefused(e)) throw e;

				return refused();
			}

			return { deletedCount, fkViolation: false, relatedRecords: [] };
		});
	}

	protected abstract runStatement(conn: Conn, statement: string): Promise<StatementResult>;

	/** Runs one statement of the query runner, with autocommit. */
	async executeQuery({ query, db }: QueryParams): Promise<ExecuteQueryResult> {
		return this.connect(db, (conn) =>
			this.runQuery(query, (statement) => this.runStatement(conn, statement)),
		);
	}

	/** The column names of `tableName`, in order, or undefined when there is no such table. */
	protected abstract columnNames(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<string[] | undefined>;

	/** The column names of `tableName`; 404 when there is no such table. */
	protected async requireTable(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<string[]> {
		const columns = await this.columnNames(conn, tableName, schemaName);

		if (!columns) throw this.tableMissing(tableName);

		return columns;
	}

	/** The column names of `tableName`; 404 when the table or `columnName` is missing. */
	protected async requireColumn(
		conn: Conn,
		tableName: string,
		columnName: string,
		schemaName?: string,
	): Promise<string[]> {
		const columns = await this.requireTable(conn, tableName, schemaName);

		if (!columns.includes(columnName)) throw this.columnMissing(tableName, columnName);

		return columns;
	}

	/** 409 when `columns` of `tableName` already hold `columnName`. */
	protected assertColumnAbsent(columns: string[], tableName: string, columnName: string) {
		if (columns.includes(columnName)) throw this.columnExists(tableName, columnName);
	}

	/** The indexes of `tableName`, its primary key first; callers check that the table exists. */
	protected abstract listIndexes(
		conn: Conn,
		tableName: string,
		schemaName?: string,
	): Promise<ListedIndex[]>;

	protected createIndexSql({
		tableName,
		schemaName,
		indexName,
		columns,
		isUnique,
	}: CreateIndexParams): string {
		const q = this.quoteIdentifier;

		return `CREATE ${isUnique ? "UNIQUE " : ""}INDEX ${q(indexName)} ON ${this.tableRef(tableName, schemaName)} (${columns.map(q).join(", ")})`;
	}

	protected dropIndexSql(index: ListedIndex, _tableName: string): string {
		return `DROP INDEX ${this.quoteIdentifier(index.indexName)}`;
	}

	/** The answer to a driver error of CREATE or DROP INDEX: a name taken, a column that cannot be indexed. */
	protected indexError(_e: Error): DriverErrorClass | undefined {
		return undefined;
	}

	async getTableIndexes({
		tableName,
		schemaName,
		db,
	}: TableParams): Promise<IndexInfoSchemaType[]> {
		const indexes = await this.connect(db, async (conn) => {
			await this.requireTable(conn, tableName, schemaName);

			return this.listIndexes(conn, tableName, schemaName);
		});

		return indexes.map(({ schemaName: _schemaName, ...index }) => index);
	}

	async createIndex(params: CreateIndexParams): Promise<void> {
		const { tableName, schemaName, columns, db } = params;

		await this.connect(db, async (conn) => {
			const existing = await this.requireTable(conn, tableName, schemaName);
			const missing = columns.find((column) => !existing.includes(column));

			if (missing !== undefined) throw this.columnMissing(tableName, missing, 400);

			await this.runIndexDdl(conn, this.createIndexSql(params));
		});
	}

	async dropIndex({ tableName, schemaName, indexName, db }: DropIndexParams): Promise<void> {
		await this.connect(db, async (conn) => {
			await this.requireTable(conn, tableName, schemaName);

			const index = (await this.listIndexes(conn, tableName, schemaName)).find(
				(candidate) => candidate.indexName === indexName,
			);

			if (!index)
				throw new HTTPException(404, {
					message: `Index "${indexName}" does not exist on table "${tableName}"`,
				});

			if (index.kind !== "index")
				throw new HTTPException(400, {
					message: `Index "${indexName}" backs a constraint; drop the constraint to remove it`,
				});

			await this.runIndexDdl(conn, this.dropIndexSql(index, tableName));
		});
	}

	private async runIndexDdl(conn: Conn, sql: string) {
		await answering(
			() => this.execute(conn, sql),
			(e) => this.indexError(e),
		);
	}

	/** `tableName` as SQL: quoted, and schema-qualified on an engine that has schemas. */
	protected tableRef(tableName: string, _schemaName?: string): string {
		return this.quoteIdentifier(tableName);
	}

	/** Every column of `tableName`, qualified by `alias` when given, for a read of whole rows. */
	protected async selectList(
		_conn: Conn,
		_tableName: string,
		_schemaName?: string,
		alias?: string,
	): Promise<string> {
		return alias ? `${alias}.*` : "*";
	}

	/** Up to RELATED_SAMPLE rows of a table, aliased `c`, after `rest`: its joins and WHERE. */
	protected async sampleRows(
		conn: Conn,
		fk: ReferencingKey,
		rest: string,
		values: unknown[],
	): Promise<Record<string, unknown>[]> {
		return this.rows(
			conn,
			`SELECT ${await this.selectList(conn, fk.table, fk.schema, "c")} FROM ${this.tableRef(fk.table, fk.schema)} c ${rest} ${this.limitSql("", RELATED_SAMPLE, 0)}`,
			values,
		);
	}

	/** The rows of each referencing table that hold a reference, for a refused table drop. */
	protected rowsReferencingTable(
		conn: Conn,
		keys: ReferencingKey[],
	): Promise<RelatedRecord[]> {
		const q = this.quoteIdentifier;

		return this.relatedRecords(keys, (fk) =>
			this.sampleRows(
				conn,
				fk,
				`WHERE ${fk.columns.map((column) => `c.${q(column)} IS NOT NULL`).join(" AND ")}`,
				[],
			),
		);
	}

	/**
	 * The rows that reference the rows of `tableName` matching `parentWhere`, a condition on
	 * the referenced table aliased `p` whose bound `values` it carries.
	 */
	protected async rowsReferencingRows(
		conn: Conn,
		tableName: string,
		schemaName: string | undefined,
		parentWhere: string,
		values: unknown[],
	): Promise<RelatedRecord[]> {
		const q = this.quoteIdentifier;

		return this.relatedRecords(await this.referencingKeys(conn, tableName, schemaName), (fk) =>
			this.sampleRows(
				conn,
				fk,
				`JOIN ${this.tableRef(tableName, schemaName)} p ON ${fk.columns
					.map((column, i) => `c.${q(column)} = p.${q(fk.referencedColumns[i])}`)
					.join(" AND ")} WHERE ${parentWhere}`,
				values,
			),
		);
	}

	private async relatedRecords(
		keys: ReferencingKey[],
		sample: (fk: ReferencingKey) => Promise<Record<string, unknown>[]>,
	): Promise<RelatedRecord[]> {
		const related: RelatedRecord[] = [];

		for (const fk of keys) {
			const records = await sample(fk);

			if (records.length)
				related.push({
					tableName: fk.table,
					columnName: fk.columns.join(", "),
					constraintName: fk.constraintName,
					records,
				});
		}

		return related;
	}

	/** One UPDATE per record, matched on every key column, in one transaction. */
	async updateRecords({
		tableName,
		schemaName,
		db,
		primaryKeys: keyColumns,
		updates,
	}: UpdateRecordsParams): Promise<{ updatedCount: number }> {
		const q = this.quoteIdentifier;
		const groups = this.groupUpdatesByKey(updates, keyColumns);

		const updatedCount = await this.transaction(db, async (conn) => {
			const { primaryKey, bindValue } = await this.writeTarget(conn, tableName, schemaName);

			this.assertWholeKey(primaryKey, keyColumns);
			let total = 0;

			for (const { keyValues, rowUpdates } of groups) {
				const { values, bind } = createBinds(this.placeholder);

				const set = rowUpdates.map(
					(u) =>
						`${q(u.columnName)} = ${u.useDefault ? "DEFAULT" : bindValue(u.columnName, u.value, bind)}`,
				);

				const where = keyColumns.map(
					(column, i) => `${q(column)} = ${bindValue(column, keyValues[i], bind)}`,
				);

				const changed = await this.execute(
					conn,
					`UPDATE ${this.tableRef(tableName, schemaName)} SET ${set.join(", ")} WHERE ${where.join(" AND ")}`,
					values,
				);

				if (changed === 0)
					throw new HTTPException(404, {
						message: `Record with ${this.describeKey(keyColumns, keyValues)} not found in table "${tableName}"`,
					});
				total += changed;
			}

			return total;
		});

		return { updatedCount };
	}

	/** Columns an INSERT leaves out even when a record names them. */
	protected async skippedInsertColumns(_conn: Conn, _tableName: string): Promise<string[]> {
		return [];
	}

	/** What follows `INSERT INTO <table>` for a record that names no column: a row of defaults. */
	protected async insertDefaultsSql(_conn: Conn, _tableName: string): Promise<string> {
		return "DEFAULT VALUES";
	}

	/**
	 * The INSERT of a record, with its values bound the way writes bind them. It names only the
	 * record's own columns, so every other column takes its DEFAULT.
	 */
	protected async inserter(conn: Conn, tableName: string, schemaName?: string) {
		const q = this.quoteIdentifier;
		const { bindValue } = await this.writeTarget(conn, tableName, schemaName);
		const skipped = await this.skippedInsertColumns(conn, tableName);
		const table = this.tableRef(tableName, schemaName);

		return async (record: Record<string, unknown>) => {
			const columns = Object.keys(record).filter((column) => !skipped.includes(column));

			if (!columns.length)
				return {
					sql: `INSERT INTO ${table} ${await this.insertDefaultsSql(conn, tableName)}`,
					values: [],
				};

			const { values, bind } = createBinds(this.placeholder);
			const row = columns.map((column) => bindValue(column, record[column] ?? null, bind));

			return {
				sql: `INSERT INTO ${table} (${columns.map(q).join(", ")}) VALUES (${row.join(", ")})`,
				values,
			};
		};
	}

	/** One INSERT, committed on its own. */
	async addRecord({
		tableName,
		schemaName,
		db,
		data,
	}: AddRecordParams): Promise<{ insertedCount: number }> {
		const insertedCount = await this.connect(db, async (conn) => {
			const insert = await this.inserter(conn, tableName, schemaName);
			const { sql, values } = await insert(data);

			return this.execute(conn, sql, values);
		});

		if (insertedCount === 0)
			throw new HTTPException(500, { message: `Failed to insert record into "${tableName}"` });

		return { insertedCount };
	}

	/** The error of the record at `index` of a bulk insert: its status, named by its position. */
	protected recordInsertFailure(error: unknown, index: number): HTTPException {
		const failure = this.classifyError(error);

		return new HTTPException(failure.status, {
			message: `Failed to insert record ${index + 1}: ${failure.message}`,
			cause: error,
		});
	}

	/** One INSERT per record, in one transaction; a failure names the record by its position. */
	async bulkInsertRecords({
		tableName,
		schemaName,
		records,
		db,
	}: BulkInsertRecordsParams): Promise<BulkInsertResult> {
		await this.transaction(db, async (conn) => {
			const insert = await this.inserter(conn, tableName, schemaName);

			for (const [i, record] of records.entries()) {
				const { sql, values } = await insert(record);

				try {
					await this.execute(conn, sql, values);
				} catch (error) {
					throw this.recordInsertFailure(error, i);
				}
			}
		});

		return bulkInserted(records.length);
	}

	/** One DELETE; rows another table still references refuse it with those rows. */
	async deleteRecords({
		tableName,
		schemaName,
		primaryKeys,
		db,
	}: DeleteRecordParams): Promise<DeleteRecordResult> {
		const { columnName } = primaryKeys[0];
		const column = this.quoteIdentifier(columnName);

		return this.connect(db, async (conn) => {
			const { primaryKey, bindValue } = await this.writeTarget(conn, tableName, schemaName);

			this.assertDeletableKey(primaryKey);
			const { values, bind } = createBinds(this.placeholder);
			const list = primaryKeys.map((pk) => bindValue(columnName, pk.value, bind)).join(", ");

			try {
				const deletedCount = await this.execute(
					conn,
					`DELETE FROM ${this.tableRef(tableName, schemaName)} WHERE ${column} IN (${list})`,
					values,
				);

				return { deletedCount, fkViolation: false, relatedRecords: [] };
			} catch (e) {
				if (!this.isFkViolation(e)) throw e;

				return {
					deletedCount: 0,
					fkViolation: true,
					relatedRecords: await this.rowsReferencingRows(
						conn,
						tableName,
						schemaName,
						`p.${column} IN (${list})`,
						values,
					),
				};
			}
		});
	}

	/**
	 * Deletes the rows and, children first, every row that references them through any
	 * chain of foreign keys, in one transaction. Rows are read through selectList and every key
	 * binds as a write binds it. Foreign key checks stay on: a dependent row this walk misses
	 * fails the delete and rolls it back. A cycle of rows is missed, and so is a reference by a
	 * pg timestamp finer than a millisecond or a SQL Server one with a fraction of a second: the
	 * driver carries it as a Date.
	 */
	async forceDeleteRecords({
		tableName,
		schemaName,
		primaryKeys,
		db,
	}: DeleteRecordParams): Promise<{ deletedCount: number }> {
		const q = this.quoteIdentifier;

		return this.transaction(db, async (conn) => {
			this.assertDeletableKey(await this.primaryKey(conn, tableName, schemaName));
			// Keys already handled per table and columns: a table reached again by another
			// path still deletes its new rows, and a cycle ends once no key is new.
			const handled = new Map<string, Set<string>>();

			const purge = async (
				table: string,
				schema: string | undefined,
				columns: string[],
				reached: unknown[][],
			): Promise<number> => {
				const id = JSON.stringify([schema, table, columns]);
				const seen = handled.get(id) ?? new Set<string>();
				handled.set(id, seen);
				const keyOf = (key: unknown[]) => JSON.stringify(key.map(String));
				const keys = reached.filter((key) => !seen.has(keyOf(key)));

				if (!keys.length) return 0;

				for (const key of keys) seen.add(keyOf(key));
				const ref = this.tableRef(table, schema);
				const { bindValue } = await this.writeTarget(conn, table, schema);
				const selected = await this.selectList(conn, table, schema);

				const matching = (bind: Bind) => {
					const value = (key: unknown[], i: number) => bindValue(columns[i], key[i], bind);

					return columns.length === 1
						? `${q(columns[0])} IN (${keys.map((key) => value(key, 0)).join(", ")})`
						: `(${keys.map((key) => `(${columns.map((c, i) => `${q(c)} = ${value(key, i)}`).join(" AND ")})`).join(" OR ")})`;
				};

				let deleted = 0;

				for (const fk of await this.referencingKeys(conn, table, schema)) {
					const { values, bind } = createBinds(this.placeholder);

					const referenced = await this.rows<Record<string, unknown>>(
						conn,
						`SELECT ${selected} FROM ${ref} WHERE ${matching(bind)}`,
						values,
					);

					deleted += await purge(
						fk.table,
						fk.schema,
						fk.columns,
						referenced.map((row) => fk.referencedColumns.map((c) => row[c])),
					);
				}

				const { values, bind } = createBinds(this.placeholder);

				return (
					deleted +
					(await this.execute(conn, `DELETE FROM ${ref} WHERE ${matching(bind)}`, values))
				);
			};

			return {
				deletedCount: await purge(
					tableName,
					schemaName,
					[primaryKeys[0].columnName],
					primaryKeys.map((pk) => [pk.value]),
				),
			};
		});
	}

	async exportTableData({
		tableName,
		schemaName,
		db,
	}: TableParams): Promise<{ cols: string[]; rows: Record<string, unknown>[] }> {
		return this.connect(db, async (conn) => {
			const columns = await this.requireTable(conn, tableName, schemaName);

			const rows = await this.rows(
				conn,
				`SELECT ${await this.selectList(conn, tableName, schemaName)} FROM ${this.tableRef(tableName, schemaName)}`,
			);

			return { cols: rows.length ? Object.keys(rows[0]) : columns, rows };
		});
	}
}
