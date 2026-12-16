export const connectionKeys = {
	state: () => ["connections"] as const,
	/** Not app-wide: dropped on a connection switch, so the Connect page asks again. */
	discovered: () => ["discoveredConnections"] as const,
};

export const databaseKeys = {
	list: () => ["databasesList"] as const,
	current: () => ["currentDatabase"] as const,
	connectionInfo: () => ["databaseConnectionInfo"] as const,
};

export const tableKeys = {
	lists: () => ["tablesList"] as const,
	list: (db?: string | null) => ["tablesList", db] as const,
	// Under the list key, so invalidating the tables list refreshes the visualizer too.
	graph: (db?: string | null) => ["tablesList", db, "graph"] as const,
	allColumns: () => ["tableColumns"] as const,
	columnsByTable: (tableName: string) => ["tableColumns", tableName] as const,
	columns: (tableName?: string, db?: string | null, schemaName?: string) =>
		["tableColumns", tableName, db, schemaName] as const,
	allData: () => ["tableData"] as const,
	dataByTable: (tableName: string) => ["tableData", tableName] as const,
	data: ({
		tableName,
		cursor,
		limit,
		direction,
		sort,
		order,
		filters,
		db,
		schemaName,
	}: {
		tableName: string;
		schemaName?: string;
		cursor?: string | null;
		limit?: string | null;
		direction?: string | null;
		sort?: string | null;
		order?: string | null;
		filters?: string | null;
		db?: string | null;
	}) =>
		[
			"tableData",
			tableName,
			cursor,
			limit,
			direction,
			sort,
			order,
			filters,
			db,
			schemaName,
		] as const,
};

export const indexKeys = {
	all: () => ["table-indexes"] as const,
	byTable: (tableName: string) => ["table-indexes", tableName] as const,
	table: (tableName: string, db?: string | null, schemaName?: string) =>
		["table-indexes", tableName, db, schemaName] as const,
};

export const serverLogKeys = {
	database: (db?: string | null) => ["server-logs", db] as const,
};

export const routineKeys = {
	all: ["routines"] as const,
	database: (db?: string | null) => ["routines", db] as const,
};

export const redisKeyBrowserKeys = {
	all: ["redis-keys"] as const,
	list: (db: string | null, search: string, exactPattern: boolean, type: string) =>
		["redis-keys", "list", db, search, exactPattern, type] as const,
	detail: (
		db: string | null,
		key: string | null,
		full: boolean,
		direction: "forward" | "backward",
	) => ["redis-keys", "detail", db, key, full, direction] as const,
};

export const chatKeys = {
	rateLimit: () => ["rate-limit"] as const,
};
