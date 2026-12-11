import type {
	AddColumnParamsSchemaType,
	AddRecordSchemaType,
	AlterColumnParamsSchemaType,
	BulkInsertRecordsParams,
	BulkInsertResult,
	ColumnInfoSchemaType,
	ConnectionInfoSchemaType,
	CreateIndexParamsSchemaType,
	CreateTableSchemaType,
	DatabaseInfoSchemaType,
	DatabaseSchemaType,
	DeleteColumnParamsSchemaType,
	DeleteRecordParams,
	DeleteRecordResult,
	DeleteTableParams,
	DeleteTableResult,
	DropIndexParamsSchemaType,
	ExecuteQueryResult,
	FilterType,
	IndexInfoSchemaType,
	RenameColumnParamsSchemaType,
	RenameTableParamsSchemaType,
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

/** A write to a table of `db`; `params` names the table and what to write. */
export interface RecordWrite<T> extends DbParams {
	schemaName?: string;
	params: T;
}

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
	createTable(params: DbParams & { tableData: CreateTableSchemaType }): Promise<void>;
	deleteTable(params: DeleteTableParams): Promise<DeleteTableResult>;
	renameTable(params: RenameTableParamsSchemaType): Promise<void>;
	getTableSchema(params: TableParams): Promise<string>;

	getTableColumns(params: TableParams): Promise<ColumnInfoSchemaType[]>;
	addColumn(params: AddColumnParamsSchemaType): Promise<void>;
	deleteColumn(params: DeleteColumnParamsSchemaType): Promise<void>;
	alterColumn(params: AlterColumnParamsSchemaType): Promise<void>;
	renameColumn(params: RenameColumnParamsSchemaType): Promise<void>;

	getTableIndexes(params: TableParams): Promise<IndexInfoSchemaType[]>;
	createIndex(params: CreateIndexParamsSchemaType): Promise<void>;
	dropIndex(params: DropIndexParamsSchemaType): Promise<void>;

	getTableData(params: GetTableDataParams): Promise<TableDataResultSchemaType>;
	addRecord(params: RecordWrite<AddRecordSchemaType>): Promise<{ insertedCount: number }>;
	updateRecords(
		params: RecordWrite<UpdateRecordsSchemaType>,
	): Promise<{ updatedCount: number }>;
	deleteRecords(params: DeleteRecordParams): Promise<DeleteRecordResult>;
	forceDeleteRecords(params: DeleteRecordParams): Promise<{ deletedCount: number }>;
	bulkInsertRecords(params: BulkInsertRecordsParams): Promise<BulkInsertResult>;
	exportTableData(
		params: TableParams,
	): Promise<{ cols: string[]; rows: Record<string, unknown>[] }>;

	executeQuery(params: DbParams & { query: string }): Promise<ExecuteQueryResult>;

	/** The newest entries of the server's own log, or why the server keeps it out of reach. */
	getServerLogs(params: DbParams): Promise<ServerLogsResult>;
	getRoutines(params: DbParams): Promise<RoutineInfoSchemaType[]>;

	/** The status and message the API answers a failure of this engine's request with. */
	classifyError(e: unknown): HTTPException;
}
