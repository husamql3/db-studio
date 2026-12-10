import {
	REDIS_KEY_TYPES,
	type AddRecordSchemaType,
	type BulkInsertRecordsParams,
	type BulkInsertResult,
	type ColumnInfoSchemaType,
	type ConnectionInfoSchemaType,
	type DatabaseInfoSchemaType,
	type DatabaseSchemaType,
	type DeleteRecordParams,
	type ExecuteQueryResult,
	type RedisKeyType,
	type ServerLogsResult,
	type TableDataResultSchemaType,
	type TableInfoSchemaType,
	type UpdateRecordsSchemaType,
} from "@db-studio/shared/types";
import type { Redis } from "ioredis";
import { z } from "zod";
import type { GetTableDataParams } from "@/adapters/adapter.interface.js";
import { READ_ONLY_MESSAGE, type DriverErrorClass } from "@/adapters/base.adapter.js";
import { bulkInsertOutcome, type RecordError } from "@/adapters/bulk-insert.js";
import { ForeignKeyFreeAdapter } from "@/adapters/foreign-key-free.adapter.js";
import type { IKeyValueAdapter } from "@/adapters/key-value-adapter.interface.js";
import { UnsupportedRedisServer } from "@/connectors/redis.js";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";
import {
	applyKeyAction,
	createKey,
	deleteKey,
	getKeyDetails,
	getStringChunk,
	scanKeys,
} from "./redis.key-browser.js";
import {
	createValue,
	execWatched,
	KEY_COLUMN,
	KEY_TYPES,
	keyExists,
	keyGone,
	parseValue,
	replaceValue,
	TTL_COLUMN,
	tableType,
} from "./redis.key-types.js";
import {
	keysOfType,
	readClient,
	resumeAt,
	scopedCursor,
	typeCounts,
	writeTo,
} from "./redis.keyspace.js";
import { runCommand } from "./redis.runner.js";
import { connectionInfo, databasesList, serverLogs } from "./redis.server-info.js";

/** SCAN calls one grid page may take to fill itself before it answers short. */
const SCAN_ROUND_TRIP_CAP = 10;

/**
 * Where a grid page resumes. SCAN answers in batches that rarely end on a page boundary, so the
 * keys of the last batch the page had no room for travel in `pending`; `scanCursor` "0" means
 * the scan already finished.
 */
const gridPositionSchema = z.object({
	scanCursor: z.string().regex(/^\d+$/),
	pending: z.array(z.string()),
});

/**
 * Replies that mean the server cannot serve now: auth required (NOAUTH), invalid credentials
 * (WRONGPASS), dataset loading (LOADING), server busy (BUSY), cluster down (CLUSTERDOWN).
 */
const UNAVAILABLE_REPLY = /^(NOAUTH|WRONGPASS|LOADING|BUSY|CLUSTERDOWN)\b/;

const columnsOf = (type: RedisKeyType): ColumnInfoSchemaType[] => [
	KEY_COLUMN,
	...KEY_TYPES[type].columns,
	TTL_COLUMN,
];

/** A grid `ttl` cell, in seconds, as a TTL in milliseconds; null for none. */
const ttlMsOf = (ttl: unknown): number | null => {
	const seconds = Number(ttl);

	return Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : null;
};

const keyOf = (key: unknown): string => {
	if (key === undefined || key === null || key === "")
		throw new HTTPException(400, { message: "Field 'key' is required" });

	return String(key);
};

/** The rows of `keys` of `type`; a key gone since it was listed has none. */
const gridRows = async (client: Redis, type: RedisKeyType, keys: string[]) =>
	(
		await Promise.all(
			keys.map(async (key) => {
				const ttl = await client.ttl(key);

				return ttl === -2 ? [] : [{ key, ...(await KEY_TYPES[type].read(client, key)), ttl }];
			}),
		)
	).flat();

/**
 * Redis mapped onto six type-tables, one per key type, a row per key; its keys browsed one by
 * one through `IKeyValueAdapter`.
 */
export class RedisAdapter extends ForeignKeyFreeAdapter implements IKeyValueAdapter {
	scanKeys = scanKeys;
	getKeyDetails = getKeyDetails;
	getStringChunk = getStringChunk;
	createKey = createKey;
	applyKeyAction = applyKeyAction;
	deleteKey = deleteKey;

	protected override classifyDriverError(e: Error): DriverErrorClass | undefined {
		if (e instanceof UnsupportedRedisServer) return { status: 400 };

		if (e.name !== "ReplyError") return undefined;

		if (e.message.startsWith("READONLY")) return { status: 403, message: READ_ONLY_MESSAGE };

		if (e.message.startsWith("NOPERM")) return { status: 403 };

		return { status: UNAVAILABLE_REPLY.test(e.message) ? 503 : 400 };
	}

	/** The key type whose type-table is `tableName`; 404 when there is none. */
	private typeOf(tableName: string): RedisKeyType {
		const type = tableType(tableName);

		if (!type) throw this.tableMissing(tableName);

		return type;
	}

	override getDatabasesList(): Promise<DatabaseInfoSchemaType[]> {
		return databasesList();
	}

	override async getCurrentDatabase(): Promise<DatabaseSchemaType> {
		return { db: String(connector("redis").defaultDb) };
	}

	override getDatabaseConnectionInfo(): Promise<ConnectionInfoSchemaType> {
		return connectionInfo();
	}

	override getServerLogs({ db }: { db: DatabaseSchemaType["db"] }): Promise<ServerLogsResult> {
		return serverLogs(db);
	}

	override executeQuery({
		query,
		db,
	}: {
		query: string;
		db: string;
	}): Promise<ExecuteQueryResult> {
		return runCommand(db, query);
	}

	override async getTablesList(db: DatabaseSchemaType["db"]): Promise<TableInfoSchemaType[]> {
		const { counts, estimated } = await typeCounts(db);

		return REDIS_KEY_TYPES.map((type) => ({
			tableName: KEY_TYPES[type].table,
			rowCount: counts[type],
			...(estimated && { rowCountEstimated: true }),
		}));
	}

	override async getTableSchema({ tableName }: { tableName: string }): Promise<string> {
		const type = this.typeOf(tableName);
		const { commands, shape } = KEY_TYPES[type];

		const columns = columnsOf(type).map(
			(c) => `${c.columnName} (${c.dataTypeLabel}${c.isPrimaryKey ? ", PK" : ""})`,
		);

		return [
			`-- Redis ${type} keys, one row per key`,
			`-- Columns: ${columns.join(", ")}; ttl is in seconds, -1 for none`,
			`-- A written value is ${shape}`,
			`-- Backed by: ${commands} / EXPIRE`,
		].join("\n");
	}

	override async getTableColumns({
		tableName,
	}: {
		tableName: string;
	}): Promise<ColumnInfoSchemaType[]> {
		return columnsOf(this.typeOf(tableName));
	}

	override async getTableData(params: GetTableDataParams): Promise<TableDataResultSchemaType> {
		const { tableName, db, cursor, limit = 50, direction = "asc" } = params;

		if (direction === "desc") {
			throw new HTTPException(400, {
				message:
					"Backward pagination is not supported for Redis tables (SCAN is forward-only)",
			});
		}

		const type = this.typeOf(tableName);
		const client = await readClient(db);
		const scope = { table: tableName };

		const position = cursor
			? resumeAt(cursor, scope, gridPositionSchema)
			: { scanCursor: "0", pending: [] };

		const keys = [...position.pending];
		let { scanCursor } = position;

		let scanned = cursor !== undefined && scanCursor === "0";

		for (
			let rounds = 0;
			!scanned && keys.length < limit && rounds < SCAN_ROUND_TRIP_CAP;
			rounds++
		) {
			const [next, batch] = await client.scan(
				scanCursor,
				"COUNT",
				Math.max(limit * 2, 100),
				"TYPE",
				type,
			);

			keys.push(...batch);
			scanCursor = next;
			scanned = next === "0";
		}

		const pending = keys.slice(limit);
		const hasNextPage = !scanned || pending.length > 0;

		const [rows, { counts, estimated }] = await Promise.all([
			gridRows(client, type, keys.slice(0, limit)),
			typeCounts(db),
		]);

		return {
			data: rows,
			meta: {
				limit,
				total: counts[type],
				...(estimated && { totalEstimated: true }),
				hasNextPage,
				hasPreviousPage: false,
				nextCursor: hasNextPage ? scopedCursor(scope, { scanCursor, pending }) : null,
				prevCursor: null,
			},
		};
	}

	override async exportTableData({
		tableName,
		db,
	}: {
		tableName: string;
		db: DatabaseSchemaType["db"];
	}): Promise<{ cols: string[]; rows: Record<string, unknown>[] }> {
		const type = this.typeOf(tableName);
		const client = await readClient(db);

		return {
			cols: columnsOf(type).map((c) => c.columnName),
			rows: await gridRows(client, type, await keysOfType(client, type)),
		};
	}

	/** Creates the key a grid record names; 409 when it exists. */
	private async createRecord(
		client: Redis,
		type: RedisKeyType,
		record: Record<string, unknown>,
	) {
		const key = keyOf(record.key);
		await createValue(client, key, parseValue(type, record.value), ttlMsOf(record.ttl));
	}

	override async addRecord({
		db,
		params: { tableName, data },
	}: {
		db: DatabaseSchemaType["db"];
		params: AddRecordSchemaType;
	}): Promise<{ insertedCount: number }> {
		const type = this.typeOf(tableName);
		await writeTo(db, (client) => this.createRecord(client, type, data));

		return { insertedCount: 1 };
	}

	override async bulkInsertRecords({
		tableName,
		records,
		db,
	}: BulkInsertRecordsParams): Promise<BulkInsertResult> {
		const type = this.typeOf(tableName);
		const failed: RecordError[] = [];

		await writeTo(db, async (client) => {
			for (const [recordIndex, record] of records.entries()) {
				try {
					await this.createRecord(client, type, record);
				} catch (e) {
					if (!(e instanceof HTTPException)) throw e;
					failed.push({ recordIndex, error: e.message });
				}
			}
		});

		return bulkInsertOutcome(records.length, failed);
	}

	/**
	 * Writes a grid row's edited cells to `key`: a new `key` renames it, a new `value` replaces
	 * it, keeping its TTL, and a new `ttl` sets that.
	 */
	private async updateRow(
		client: Redis,
		type: RedisKeyType,
		key: string,
		cells: Record<string, unknown>,
	): Promise<void> {
		// A stream's columns describe it; its entries are no cell to replace.
		const writable = new Set(["key", "ttl", "value"]);

		const readOnly = Object.keys(cells).find(
			(column) =>
				!writable.has(column) || !columnsOf(type).some((c) => c.columnName === column),
		);

		if (readOnly)
			throw new HTTPException(400, {
				message: `The "${readOnly}" column of ${KEY_TYPES[type].table} is read-only`,
			});

		const newKey = "key" in cells ? keyOf(cells.key) : key;
		const value = "value" in cells ? parseValue(type, cells.value) : null;
		await client.watch(key, newKey);
		const ttlMs = await client.pttl(key);

		if (ttlMs === -2) throw keyGone();

		if (newKey !== key && (await client.exists(newKey))) throw keyExists();

		const tx = client.multi();

		if (value) replaceValue(tx, key, newKey, value);
		else if (newKey !== key) tx.rename(key, newKey);

		const expiry = "ttl" in cells ? ttlMsOf(cells.ttl) : ttlMs > 0 ? ttlMs : null;

		if (expiry !== null) tx.pexpire(newKey, expiry);
		else if (!value) tx.persist(newKey);

		await execWatched(tx);
	}

	override async updateRecords({
		db,
		params: { tableName, updates },
	}: {
		db: DatabaseSchemaType["db"];
		params: UpdateRecordsSchemaType;
	}): Promise<{ updatedCount: number }> {
		const type = this.typeOf(tableName);
		const rows = this.groupUpdatesByKey(updates, [KEY_COLUMN.columnName]);

		await writeTo(db, async (client) => {
			for (const { keyValues, rowUpdates } of rows) {
				await this.updateRow(
					client,
					type,
					String(keyValues[0]),
					Object.fromEntries(rowUpdates.map((update) => [update.columnName, update.value])),
				);
			}
		});

		return { updatedCount: rows.length };
	}

	protected override async deleteRows({ tableName, primaryKeys, db }: DeleteRecordParams) {
		this.typeOf(tableName);

		return writeTo(db, (client) => client.del(...primaryKeys.map((pk) => String(pk.value))));
	}
}
