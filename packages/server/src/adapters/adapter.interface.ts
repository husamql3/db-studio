import type {
	AddRecordSchemaType,
	AlterColumnSchemaType,
	BulkInsertRecordsSchemaType,
	BulkInsertResult,
	ColumnInfoSchemaType,
	ConnectionInfoSchemaType,
	CreateIndexSchemaType,
	CreateTableSchemaType,
	DatabaseInfoSchemaType,
	DatabaseSchemaType,
	DeleteRecordResult,
	DeleteRecordSchemaType,
	DeleteTableResult,
	ExecuteQueryResult,
	FieldDataType,
	FilterType,
	IndexInfoSchemaType,
	RenameColumnSchemaType,
	RenameTableSchemaType,
	RoutineInfoSchemaType,
	ServerLogsResult,
	SortDirection,
	SortType,
	TableDataResultSchemaType,
	TableInfoSchemaType,
	UpdateRecordsSchemaType,
} from "@db-studio/shared/types";
import type { ServerAddress } from "@/connection-url.js";
import type { HTTPException } from "@/http-exception.js";

/** What an engine's chat prompt is written from. */
export type ChatPromptParts = {
	/** The schema, as the chat route writes it for the prompt. */
	context: string;
	label: string;
	/** The code fence tag the runner runs. */
	fence: string;
};

/** The database a request works in. */
export interface DbParams {
	db: DatabaseSchemaType["db"];
}

/** A table of `db`, in `schemaName` on an engine with several schemas. */
export interface TableParams extends DbParams {
	tableName: string;
	schemaName?: string;
}

/** A column of a table. */
export interface ColumnParams extends TableParams {
	columnName: string;
}

/** A drop that, with `cascade`, also drops what depends on what it drops. */
type Cascade = { cascade?: boolean };

export type CreateTableParams = DbParams & { tableData: CreateTableSchemaType };

export type RenameTableParams = TableParams & RenameTableSchemaType;

export type DeleteTableParams = TableParams & Cascade;

export type AddColumnParams = TableParams & FieldDataType;

export type AlterColumnParams = ColumnParams & AlterColumnSchemaType;

export type RenameColumnParams = ColumnParams & RenameColumnSchemaType;

export type DeleteColumnParams = ColumnParams & Cascade;

export type CreateIndexParams = TableParams & CreateIndexSchemaType;

export type DropIndexParams = TableParams & { indexName: string };

export type AddRecordParams = TableParams & AddRecordSchemaType;

export type UpdateRecordsParams = TableParams & UpdateRecordsSchemaType;

export type DeleteRecordParams = TableParams & DeleteRecordSchemaType;

export type BulkInsertRecordsParams = TableParams & BulkInsertRecordsSchemaType;

export type QueryParams = DbParams & { query: string };

export interface GetTableDataParams extends TableParams {
	cursor?: string;
	limit: number;
	direction?: SortDirection;
	sort?: SortType[];
	/** The key's direction when nothing is sorted. */
	order?: SortDirection;
	filters?: FilterType[];
}

export interface IDbAdapter {
	getDatabasesList(): Promise<DatabaseInfoSchemaType[]>;
	getCurrentDatabase(): Promise<DatabaseSchemaType>;
	/**
	 * `server` is the address the connection URL names, which the connection info reports: a
	 * server behind Docker or a proxy knows itself by an address the user cannot connect to.
	 */
	getDatabaseConnectionInfo(server: ServerAddress): Promise<ConnectionInfoSchemaType>;

	getTablesList(db: DatabaseSchemaType["db"]): Promise<TableInfoSchemaType[]>;
	createTable(params: CreateTableParams): Promise<void>;
	deleteTable(params: DeleteTableParams): Promise<DeleteTableResult>;
	renameTable(params: RenameTableParams): Promise<void>;
	getTableSchema(params: TableParams): Promise<string>;

	getTableColumns(params: TableParams): Promise<ColumnInfoSchemaType[]>;
	addColumn(params: AddColumnParams): Promise<void>;
	deleteColumn(params: DeleteColumnParams): Promise<void>;
	alterColumn(params: AlterColumnParams): Promise<void>;
	renameColumn(params: RenameColumnParams): Promise<void>;

	getTableIndexes(params: TableParams): Promise<IndexInfoSchemaType[]>;
	createIndex(params: CreateIndexParams): Promise<void>;
	dropIndex(params: DropIndexParams): Promise<void>;

	getTableData(params: GetTableDataParams): Promise<TableDataResultSchemaType>;
	addRecord(params: AddRecordParams): Promise<{ insertedCount: number }>;
	updateRecords(params: UpdateRecordsParams): Promise<{ updatedCount: number }>;
	deleteRecords(params: DeleteRecordParams): Promise<DeleteRecordResult>;
	forceDeleteRecords(params: DeleteRecordParams): Promise<{ deletedCount: number }>;
	bulkInsertRecords(params: BulkInsertRecordsParams): Promise<BulkInsertResult>;
	exportTableData(
		params: TableParams,
	): Promise<{ cols: string[]; rows: Record<string, unknown>[] }>;

	executeQuery(params: QueryParams): Promise<ExecuteQueryResult>;

	/** The newest entries of the server's own log, or why the server keeps it out of reach. */
	getServerLogs(params: DbParams): Promise<ServerLogsResult>;
	getRoutines(params: DbParams): Promise<RoutineInfoSchemaType[]>;

	/** The status and message the API answers a failure of this engine's request with. */
	classifyError(e: unknown): HTTPException;
}
