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
	DataTypes,
	DeleteColumnParamsSchemaType,
	DeleteRecordParams,
	DeleteRecordResult,
	DeleteTableParams,
	DeleteTableResult,
	DropIndexParamsSchemaType,
	ExecuteQueryResult,
	IndexInfoSchemaType,
	RenameColumnParamsSchemaType,
	RenameTableParamsSchemaType,
	ServerLogEntrySchemaType,
	ServerLogLevel,
	ServerLogsResult,
	StandardizedDataType,
	TableDataResultSchemaType,
	TableInfoSchemaType,
	UpdateRecordsSchemaType,
} from "@db-studio/shared/types";
import type { CollectionInfo, Db, IndexDescriptionInfo } from "mongodb";
import type { GetTableDataParams } from "@/adapters/adapter.interface.js";
import {
	assertForeignKeys,
	BaseAdapter,
	type DriverErrorClass,
} from "@/adapters/base.adapter.js";
import { visibleMongoDatabases } from "@/adapters/mongo/mongo-database-visibility.js";
import { logDetail, logsUnavailable, newestEntries } from "@/adapters/server-logs.js";
import type { ServerAddress } from "@/connection-url.js";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";
import { errorFields, writeOperationalLog } from "@/operational-log.js";
import {
	buildMatchStage,
	buildSortStage,
	decodeMongoCursor,
	encodeMongoCursor,
} from "./mongo.pipeline-builder.js";
import { coerceObjectId } from "./object-id.js";

// oxlint-disable-next-line anti-slop/no-unknown-returns -- walks arbitrary BSON documents; anything it does not convert passes through
const normalizeValue = (value: unknown): unknown => {
	if (value instanceof Date) return value.toISOString();

	if (typeof value === "bigint") return value.toString();

	if (value && typeof value === "object") {
		if (
			"_bsontype" in value &&
			value._bsontype === "ObjectId" &&
			"toHexString" in value &&
			typeof value.toHexString === "function"
		) {
			return value.toHexString();
		}

		if (Array.isArray(value)) return value.map((item) => normalizeValue(item));

		return Object.fromEntries(
			Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, normalizeValue(v)]),
		);
	}

	return value;
};

const normalizeDoc = (doc: unknown): Record<string, unknown> =>
	normalizeValue(doc) as Record<string, unknown>;

/** A record from the grid as a document to insert: an empty `_id` lets MongoDB assign one. */
const toInsertDoc = (record: Record<string, unknown>): Record<string, unknown> => {
	const doc = normalizeDoc(record);

	if (doc._id === "" || doc._id === null) delete doc._id;

	return doc;
};

const INDEX_DEFINITION_OPTIONS = [
	"sparse",
	"expireAfterSeconds",
	"partialFilterExpression",
	"collation",
] as const;

const toIndexInfo = (index: IndexDescriptionInfo): IndexInfoSchemaType => {
	const indexName = index.name ?? "";
	const isPrimary = indexName === "_id_";
	const keyValues = Object.values(index.key);
	const weights = index.weights;

	// A text index stores its text part as `_fts`/`_ftsx`; the indexed fields are in `weights`.
	const columns = weights
		? Object.keys(index.key).flatMap((field) =>
				field === "_fts" ? Object.keys(weights) : field === "_ftsx" ? [] : [field],
			)
		: Object.keys(index.key);

	const options: Record<string, unknown> = {};

	if (weights) options.weights = weights;

	for (const option of INDEX_DEFINITION_OPTIONS) {
		const value = index[option];

		if (value !== undefined && value !== null && value !== false)
			options[option] = normalizeValue(value);
	}

	const isPlain = keyValues.every((value) => value === 1) && Object.keys(options).length === 0;

	return {
		indexName,
		columns,
		isUnique: isPrimary || index.unique === true,
		isSparse: index.sparse,
		expireAfterSeconds: index.expireAfterSeconds,
		method: keyValues.find((value) => typeof value === "string") ?? null,
		kind: isPrimary ? "primary" : "index",
		// `key` always leads so the string reads on its own; its order is the index order.
		definition: isPlain ? null : JSON.stringify({ key: index.key, ...options }),
	};
};

const UNREACHABLE_ERRORS = new Set([
	"MongoNetworkError",
	"MongoServerSelectionError",
	"MongoTopologyClosedError",
]);

/** 85 IndexOptionsConflict, 86 IndexKeySpecsConflict. */
const INDEX_CONFLICT_CODES = new Set([85, 86]);

/** A duplicate key (11000), also on a unique index build, or a document the validator refuses (121). */
const CONFLICT_CODES = new Set<unknown>([11000, 121]);

const formatBytes = (bytes: number): string => {
	if (!Number.isFinite(bytes)) return "n/a";
	const units = ["B", "KB", "MB", "GB", "TB"];
	let v = bytes;
	let i = 0;

	while (v >= 1024 && i < units.length - 1) {
		v /= 1024;
		i++;
	}

	return `${v.toFixed(1)} ${units[i]}`;
};

const MONGO_BSON_TYPES = new Set([
	"double",
	"string",
	"object",
	"array",
	"binData",
	"undefined",
	"objectId",
	"bool",
	"date",
	"null",
	"regex",
	"dbPointer",
	"javascript",
	"symbol",
	"javascriptWithScope",
	"int",
	"timestamp",
	"long",
	"decimal",
	"minKey",
	"maxKey",
	// $jsonSchema's alias for int, long, double and decimal.
	"number",
]);

/**
 * The cell type and type label `getTableColumns` gives a field of each BSON type a sampled value
 * can have. A type with no closer label is labeled with its BSON type, which `toBsonType` takes
 * back, so saving an edit form unchanged keeps the field's type.
 */
const BSON_COLUMN_TYPES = {
	string: { dataType: "text", label: "text" },
	int: { dataType: "number", label: "numeric" },
	long: { dataType: "number", label: "numeric" },
	double: { dataType: "number", label: "numeric" },
	decimal: { dataType: "text", label: "decimal" },
	object: { dataType: "json", label: "json" },
	array: { dataType: "array", label: "array" },
	// A BSON Date is a UTC instant, labeled like PostgreSQL's timestamptz.
	date: { dataType: "date", label: "timestamptz" },
	bool: { dataType: "boolean", label: "boolean" },
	objectId: { dataType: "text", label: "objectId" },
	binData: { dataType: "text", label: "binData" },
	timestamp: { dataType: "text", label: "timestamp" },
	regex: { dataType: "text", label: "regex" },
	javascript: { dataType: "text", label: "javascript" },
	symbol: { dataType: "text", label: "symbol" },
	minKey: { dataType: "text", label: "minKey" },
	maxKey: { dataType: "text", label: "maxKey" },
} as const satisfies Record<string, { dataType: DataTypes; label: StandardizedDataType }>;

type SampledBsonType = keyof typeof BSON_COLUMN_TYPES | "null";

/** The BSON type each label stands for; "numeric" is $jsonSchema's "number", any number type. */
const LABEL_BSON_TYPES = new Map<string, string>(
	Object.entries(BSON_COLUMN_TYPES).map(([bsonType, { label }]) => [
		label,
		label === "numeric" ? "number" : bsonType,
	]),
);

/** The BSON type a column type names, as a BSON type or a `getTableColumns` label; 400 otherwise. */
const toBsonType = (columnType: string, columnName: string): string => {
	const bsonType = LABEL_BSON_TYPES.get(columnType) ?? columnType;

	if (!MONGO_BSON_TYPES.has(bsonType)) {
		throw new HTTPException(400, {
			message: `Unsupported MongoDB BSON type "${columnType}" for field "${columnName}"`,
		});
	}

	return bsonType;
};

/** The BSON type of each `_bsontype` the driver's wrapper classes carry. */
const WRAPPER_BSON_TYPES = new Map<string, SampledBsonType>([
	["ObjectId", "objectId"],
	["Decimal128", "decimal"],
	["Binary", "binData"],
	["Timestamp", "timestamp"],
	["BSONRegExp", "regex"],
	["Code", "javascript"],
	["BSONSymbol", "symbol"],
	["MinKey", "minKey"],
	["MaxKey", "maxKey"],
	["Long", "long"],
	["Int32", "int"],
	["Double", "double"],
]);

const inferBsonType = (value: unknown): SampledBsonType => {
	if (value === null || value === undefined) return "null";

	if (value instanceof Date) return "date";

	if (value instanceof RegExp) return "regex";

	if (typeof value === "boolean") return "bool";

	if (typeof value === "number") return Number.isInteger(value) ? "int" : "double";

	if (typeof value === "bigint") return "long";

	if (Array.isArray(value)) return "array";

	if (typeof value === "object") {
		const bson = (value as { _bsontype?: string })._bsontype;

		// A DBRef is a document holding $ref and $id.
		return WRAPPER_BSON_TYPES.get(bson ?? "") ?? "object";
	}

	return "string";
};

type FieldDefault =
	| string
	| number
	| boolean
	| Date
	| null
	| FieldDefault[]
	| { [key: string]: FieldDefault };

const resolveFieldDefault = (
	defaultValue: string | null | undefined,
	columnType: string,
): FieldDefault => {
	if (defaultValue !== undefined && defaultValue !== null && defaultValue.trim() !== "") {
		try {
			return JSON.parse(defaultValue);
		} catch {
			return defaultValue;
		}
	}

	switch (columnType) {
		case "string":
			return "";
		case "number":
		case "int":
		case "long":
		case "double":
		case "decimal":
			return 0;
		case "bool":
			return false;
		case "array":
			return [];
		case "object":
			return {};
		case "date":
			return new Date();
		default:
			return null;
	}
};

/** The collection's `listCollections` entry; 404 when there is none. */
const assertCollection = async (mongoDb: Db, name: string) => {
	const [info] = await mongoDb.listCollections<CollectionInfo>({ name }).toArray();

	if (!info) throw new HTTPException(404, { message: `Collection "${name}" does not exist` });

	return info;
};

interface CollectionValidator {
	options?: {
		validator?: {
			$jsonSchema?: { properties?: Record<string, unknown>; required?: string[] };
		};
	};
}

/**
 * Changes one field's entry in the collection's `$jsonSchema` validator, keeping the rest of it,
 * the validator's other query-operator rules (collMod replaces the whole validator) and its
 * validationAction: `next` without a `type` moves the entry to `next.name`, with a `type`
 * replaces it (required unless nullable), and no `next` removes it. A collection without a
 * validator gets a "warn" one only when a type is set.
 */
const editFieldValidator = async (
	mongoDb: Db,
	tableName: string,
	info: CollectionValidator,
	columnName: string,
	next?: { name: string; type?: { bsonType: string; isNullable: boolean } },
) => {
	const validator = info.options?.validator;
	const { required: oldRequired = [], ...schema } = validator?.$jsonSchema ?? {};
	const { [columnName]: property, ...properties } = schema.properties ?? {};

	if (!next?.type && property === undefined && !oldRequired.includes(columnName)) return;

	const required = oldRequired.filter((name) => name !== columnName);

	if (next) {
		const { name, type } = next;

		if (type) {
			const { bsonType, isNullable } = type;
			properties[name] = { bsonType: isNullable ? [bsonType, "null"] : bsonType };
		} else if (property !== undefined) {
			properties[name] = property;
		}

		if (type ? !type.isNullable : oldRequired.includes(columnName)) required.push(name);
	}

	await mongoDb.command({
		collMod: tableName,
		validator: {
			...validator,
			$jsonSchema: {
				...schema,
				bsonType: "object",
				properties,
				// $jsonSchema refuses an empty `required`.
				...(required.length > 0 && { required }),
			},
		},
		...(!validator && { validationAction: "warn" }),
	});
};

/**
 * One pass over the first 200 documents: per field, in first-seen order, every BSON type seen
 * in the order seen, and whether some sampled document holds null or lacks the field.
 */
const sampleFields = async (mongoDb: Db, tableName: string) => {
	const docs = await mongoDb.collection(tableName).find({}).limit(200).toArray();

	const fields = new Map<string, { bsonTypes: Set<SampledBsonType>; present: number }>();

	for (const doc of docs) {
		for (const [key, value] of Object.entries(doc)) {
			const field = fields.get(key) ?? { bsonTypes: new Set(), present: 0 };
			field.bsonTypes.add(inferBsonType(value));
			field.present += 1;
			fields.set(key, field);
		}
	}

	return {
		sampled: docs.length,
		fields: [...fields].map(([name, { bsonTypes, present }]) => ({
			name,
			bsonTypes,
			isNullable: bsonTypes.has("null") || present < docs.length,
		})),
	};
};

const normalizeIdFilter = (filter: Record<string, unknown>): Record<string, unknown> => {
	if (filter._id && typeof filter._id === "string") {
		return { ...filter, _id: coerceObjectId(filter._id) };
	}

	if (filter._id && typeof filter._id === "object") {
		const obj = filter._id as Record<string, unknown>;

		if (Array.isArray(obj.$in)) {
			return {
				...filter,
				_id: {
					...obj,
					$in: obj.$in.map((v) => coerceObjectId(v)),
				},
			};
		}

		if (Array.isArray(obj.$nin)) {
			return {
				...filter,
				_id: {
					...obj,
					$nin: obj.$nin.map((v) => coerceObjectId(v)),
				},
			};
		}
	}

	return filter;
};

type MongoQueryPayload = {
	collection: string;
	operation:
		| "find"
		| "aggregate"
		| "insertOne"
		| "insertMany"
		| "updateOne"
		| "updateMany"
		| "deleteOne"
		| "deleteMany"
		| "count";
	filter?: Record<string, unknown>;
	pipeline?: Record<string, unknown>[];
	document?: Record<string, unknown> | Record<string, unknown>[];
	update?: Record<string, unknown>;
	options?: Record<string, unknown>;
	sort?: Record<string, 1 | -1>;
	limit?: number;
	skip?: number;
};

const MONGO_UNAUTHORIZED = 13;
const MONGO_ATLAS_ERROR = 8000;

/** The log id MongoDB gives to a slow operation. */
const MONGO_SLOW_QUERY = 51803;

const MONGO_LOG_LEVELS: Record<string, ServerLogLevel> = {
	F: "fatal",
	E: "error",
	W: "warning",
	I: "info",
};

interface MongoLogLine {
	t: { $date: string };
	s: string;
	c: string;
	id: number;
	ctx: string;
	msg: string;
	attr?: Record<string, unknown>;
}

const toServerLogEntry = ({
	t,
	s,
	c,
	id,
	ctx,
	msg,
	attr = {},
}: MongoLogLine): ServerLogEntrySchemaType => {
	if (id === MONGO_SLOW_QUERY) {
		const { ns, command, durationMillis, ...rest } = attr;

		// Driver bookkeeping such as $db, lsid and $clusterTime says nothing about the query.
		const query = Object.fromEntries(
			Object.entries((command ?? {}) as Record<string, unknown>).filter(
				([key]) => !key.startsWith("$") && key !== "lsid",
			),
		);

		return {
			ts: new Date(t.$date).toISOString(),
			level: MONGO_LOG_LEVELS[s] ?? "debug",
			rawLevel: s,
			source: c,
			message: `${ns} ${JSON.stringify(query)}`,
			durationMs: Number(durationMillis),
			detail: logDetail({ id, ctx, ...rest }),
		};
	}

	return {
		ts: new Date(t.$date).toISOString(),
		level: MONGO_LOG_LEVELS[s] ?? "debug",
		rawLevel: s,
		source: c,
		message: msg,
		detail: logDetail({ id, ctx, ...attr }),
	};
};

export class MongoAdapter extends BaseAdapter {
	protected override classifyDriverError(e: Error): DriverErrorClass | undefined {
		if (
			UNREACHABLE_ERRORS.has(e.name) ||
			e.message.includes("MongoNetworkError") ||
			e.message.includes("MongoServerSelectionError")
		)
			return { status: 503 };

		if ("code" in e && CONFLICT_CODES.has(e.code)) return { status: 409 };

		return undefined;
	}

	override async getTableData(params: GetTableDataParams): Promise<TableDataResultSchemaType> {
		const { tableName, db, cursor, limit, direction = "asc", sort = [], filters } = params;

		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);
		const filterObj = buildMatchStage(filters ?? []);
		const sortObj = buildSortStage(sort);

		const safeLimit = limit && limit > 0 ? limit : 50;
		const decodedOffset = decodeMongoCursor(cursor);
		const offset = Number.isFinite(decodedOffset) && decodedOffset >= 0 ? decodedOffset : 0;
		// A cursor is the offset of a page boundary: `asc` reads the page starting there,
		// `desc` the page ending just before it.
		const skip = direction === "desc" ? Math.max(offset - safeLimit, 0) : offset;

		const [total, rows] = await Promise.all([
			collection.countDocuments(filterObj),
			collection.find(filterObj).sort(sortObj).skip(skip).limit(safeLimit).toArray(),
		]);

		const normalizedRows = rows.map((row) => normalizeDoc(row));
		const nextOffset = skip + safeLimit;

		return {
			data: normalizedRows,
			meta: {
				limit: safeLimit,
				total,
				hasNextPage: nextOffset < total,
				hasPreviousPage: skip > 0,
				nextCursor: nextOffset < total ? encodeMongoCursor(nextOffset) : null,
				prevCursor: skip > 0 ? encodeMongoCursor(skip) : null,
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
		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);
		const rows = await collection.find({}).limit(10000).toArray();
		// Nested documents stay nested: the JSON export needs the real structure,
		// and `getExportFile` flattens them for the CSV/XLSX sheet writer.
		const normalized = rows.map((row) => normalizeDoc(row));
		const cols = Array.from(new Set(normalized.flatMap((row) => Object.keys(row))));

		return { cols, rows: normalized };
	}

	override async getDatabasesList(): Promise<DatabaseInfoSchemaType[]> {
		const client = await connector("mongodb").client();
		const admin = client.db().admin();
		const result = await admin.listDatabases();
		const databases = result.databases ?? [];

		if (!databases[0]) {
			throw new HTTPException(500, { message: "No databases returned from MongoDB" });
		}

		return visibleMongoDatabases(databases, connector("mongodb").dbName).map((db) => ({
			name: db.name,
			size: formatBytes(db.sizeOnDisk ?? 0),
			owner: "n/a",
			encoding: "n/a",
		}));
	}

	override async getCurrentDatabase(): Promise<DatabaseSchemaType> {
		return { db: connector("mongodb").dbName };
	}

	override async getDatabaseConnectionInfo(
		server: ServerAddress,
	): Promise<ConnectionInfoSchemaType> {
		const client = await connector("mongodb").client();
		const admin = client.db().admin();

		let serverStatus: {
			version?: string;
			connections?: { current?: number; available?: number };
		} = {};

		try {
			serverStatus = await admin.serverStatus();
		} catch (error) {
			writeOperationalLog("warn", "db_server_status_failed", errorFields(error));
		}

		return {
			host: server.host,
			port: server.port,
			user: "n/a",
			database: connector("mongodb").dbName,
			version: serverStatus.version ?? "unknown",
			active_connections: serverStatus.connections?.current ?? 0,
			max_connections:
				(serverStatus.connections?.current ?? 0) + (serverStatus.connections?.available ?? 0),
		};
	}

	override async getTablesList(db: DatabaseSchemaType["db"]): Promise<TableInfoSchemaType[]> {
		const mongoDb = await connector("mongodb").db(db);
		const collections = await mongoDb.listCollections().toArray();
		const results: TableInfoSchemaType[] = [];

		for (const col of collections) {
			// MongoDB reserves `system.*` for internal collections. A database with a view
			// holds `system.views`, which no role may count, so listing it failed every request.
			if (col.name.startsWith("system.")) continue;
			const rowCount = await mongoDb.collection(col.name).estimatedDocumentCount();
			results.push({ tableName: col.name, rowCount });
		}

		return results;
	}

	override async createTable({
		tableData,
		db,
	}: {
		tableData: CreateTableSchemaType;
		db: DatabaseSchemaType["db"];
	}): Promise<void> {
		const { tableName, fields, foreignKeys } = tableData;
		assertForeignKeys("mongodb", foreignKeys);
		const mongoDb = await connector("mongodb").db(db);
		const collections = await mongoDb.listCollections({ name: tableName }).toArray();

		if (collections.length > 0) {
			throw new HTTPException(409, {
				message: `Collection "${tableName}" already exists`,
			});
		}

		if (fields.length === 0) {
			await mongoDb.createCollection(tableName);

			return;
		}

		const properties: Record<string, unknown> = {};
		const required: string[] = [];

		for (const field of fields) {
			const bsonType = toBsonType(field.columnType, field.columnName);

			if (field.isArray) {
				const property: Record<string, unknown> = { bsonType: "array" };

				if (bsonType !== "array") property.items = { bsonType };

				properties[field.columnName] = property;
			} else {
				properties[field.columnName] = { bsonType };
			}

			if (!field.isNullable) required.push(field.columnName);
		}

		await mongoDb.createCollection(tableName, {
			validator: {
				$jsonSchema: {
					bsonType: "object",
					...(required.length > 0 && { required }),
					properties,
					additionalProperties: true,
				},
			},
			validationAction: "error",
		});
	}

	override async deleteTable({
		tableName,
		db,
	}: DeleteTableParams): Promise<DeleteTableResult> {
		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);
		const rowCount = await collection.estimatedDocumentCount();
		await collection.drop();

		return { deletedCount: rowCount, fkViolation: false, relatedRecords: [] };
	}

	override async renameTable(params: RenameTableParamsSchemaType): Promise<void> {
		const { tableName, newTableName, db } = params;
		this.assertDifferentTableName(tableName, newTableName);
		const mongoDb = await connector("mongodb").db(db);
		await assertCollection(mongoDb, tableName);
		const target = await mongoDb.listCollections({ name: newTableName }).toArray();

		if (target.length > 0) {
			throw new HTTPException(409, {
				message: `Collection "${newTableName}" already exists`,
			});
		}

		await mongoDb.collection(tableName).rename(newTableName);
	}

	override async getTableSchema({
		tableName,
		db,
	}: {
		tableName: string;
		db: DatabaseSchemaType["db"];
	}): Promise<string> {
		const mongoDb = await connector("mongodb").db(db);
		await assertCollection(mongoDb, tableName);
		const { sampled, fields } = await sampleFields(mongoDb, tableName);
		const totalDocs = await mongoDb.collection(tableName).estimatedDocumentCount();

		const properties: Record<string, unknown> = {};
		const required: string[] = [];

		for (const { name, bsonTypes, isNullable } of fields) {
			const typeList = Array.from(bsonTypes).filter((t) => t !== "null");

			if (!isNullable) required.push(name);
			properties[name] =
				typeList.length === 1
					? { bsonType: isNullable ? [typeList[0], "null"] : typeList[0] }
					: { bsonType: isNullable ? [...typeList, "null"] : typeList };
		}

		const schema = {
			collection: tableName,
			estimatedDocumentCount: totalDocs,
			sampledDocuments: sampled,
			jsonSchema: {
				bsonType: "object",
				required: required.length > 0 ? required : undefined,
				properties,
			},
		};

		return JSON.stringify(schema, null, 2);
	}

	override async getTableColumns({
		tableName,
		db,
	}: {
		tableName: string;
		db: DatabaseSchemaType["db"];
	}): Promise<ColumnInfoSchemaType[]> {
		const { fields } = await sampleFields(await connector("mongodb").db(db), tableName);

		if (!fields.some((field) => field.name === "_id"))
			fields.push({ name: "_id", bsonTypes: new Set(), isNullable: false });

		return fields.map(({ name: columnName, bsonTypes, isNullable }) => {
			// A field reports the type of its first non-null sampled value; one only seen null is text.
			const bsonType = [...bsonTypes].find((type) => type !== "null") ?? "string";
			const { dataType, label } = BSON_COLUMN_TYPES[bsonType];

			return {
				columnName,
				dataType,
				dataTypeLabel: label,
				isNullable,
				columnDefault: null,
				isPrimaryKey: columnName === "_id",
				isForeignKey: false,
				referencedTable: null,
				referencedColumn: null,
				enumValues: null,
			};
		});
	}

	override async addColumn(params: AddColumnParamsSchemaType): Promise<void> {
		const { tableName, columnName, defaultValue, isNullable, db } = params;
		const bsonType = toBsonType(params.columnType, columnName);
		const mongoDb = await connector("mongodb").db(db);
		const info = await assertCollection(mongoDb, tableName);

		const conflict = await mongoDb
			.collection(tableName)
			.findOne({ [columnName]: { $exists: true } });

		if (conflict) {
			throw new HTTPException(409, {
				message: `Field "${columnName}" already exists in collection "${tableName}"`,
			});
		}

		const resolvedDefault = resolveFieldDefault(defaultValue, bsonType);
		await mongoDb
			.collection(tableName)
			.updateMany({}, { $set: { [columnName]: resolvedDefault } });

		await editFieldValidator(mongoDb, tableName, info, columnName, {
			name: columnName,
			type: { bsonType, isNullable },
		});
	}

	override async deleteColumn({
		tableName,
		columnName,
		db,
	}: DeleteColumnParamsSchemaType): Promise<void> {
		const mongoDb = await connector("mongodb").db(db);
		const info = await assertCollection(mongoDb, tableName);
		// A field the validator requires cannot be unset while it does.
		await editFieldValidator(mongoDb, tableName, info, columnName);
		await mongoDb.collection(tableName).updateMany({}, { $unset: { [columnName]: "" } });
	}

	override async alterColumn(params: AlterColumnParamsSchemaType): Promise<void> {
		const { tableName, columnName, columnType, isNullable, db } = params;
		const mongoDb = await connector("mongodb").db(db);
		const info = await assertCollection(mongoDb, tableName);

		if (columnName === "_id") {
			throw new HTTPException(400, { message: 'Cannot alter the "_id" field' });
		}

		await editFieldValidator(mongoDb, tableName, info, columnName, {
			name: columnName,
			type: { bsonType: toBsonType(columnType, columnName), isNullable },
		});
	}

	override async renameColumn(params: RenameColumnParamsSchemaType): Promise<void> {
		const { tableName, columnName, newColumnName, db } = params;
		const mongoDb = await connector("mongodb").db(db);
		const info = await assertCollection(mongoDb, tableName);

		if (columnName === "_id") {
			throw new HTTPException(400, { message: 'Cannot rename the "_id" field' });
		}

		const sample = await mongoDb
			.collection(tableName)
			.findOne({ [columnName]: { $exists: true } });

		if (!sample) {
			throw new HTTPException(404, {
				message: `Field "${columnName}" does not exist in collection "${tableName}"`,
			});
		}

		const conflict = await mongoDb
			.collection(tableName)
			.findOne({ [newColumnName]: { $exists: true } });

		if (conflict) {
			throw new HTTPException(409, {
				message: `Field "${newColumnName}" already exists in collection "${tableName}"`,
			});
		}

		await editFieldValidator(mongoDb, tableName, info, columnName, { name: newColumnName });
		await mongoDb
			.collection(tableName)
			.updateMany(
				{ [columnName]: { $exists: true } },
				{ $rename: { [columnName]: newColumnName } },
			);
	}

	override async getServerLogs(): Promise<ServerLogsResult> {
		try {
			const client = await connector("mongodb").client();

			const { log } = (await client.db("admin").command({ getLog: "global" })) as {
				log: string[];
			};

			const entries = log.flatMap((line) => {
				try {
					return [toServerLogEntry(JSON.parse(line) as MongoLogLine)];
				} catch {
					// MongoDB before 4.4 writes plain-text lines, which carry no structure to read.
					return [];
				}
			});

			return {
				available: true,
				source: "getLog: 'global' (the server keeps the newest 1024 entries)",
				entries: newestEntries(entries),
			};
		} catch (e) {
			const code = (e as { code?: unknown }).code;

			if (code === MONGO_UNAUTHORIZED) {
				return logsUnavailable(
					"Reading the server log needs the getLog action, which the clusterMonitor role grants.",
				);
			}

			if (code === MONGO_ATLAS_ERROR) {
				return logsUnavailable("This Atlas tier does not allow getLog.");
			}

			throw e;
		}
	}

	private async listIndexes(mongoDb: Db, tableName: string): Promise<IndexInfoSchemaType[]> {
		await assertCollection(mongoDb, tableName);

		const indexes = (await mongoDb.collection(tableName).listIndexes().toArray()).map(
			toIndexInfo,
		);

		return indexes.sort(
			(a, b) =>
				Number(b.kind === "primary") - Number(a.kind === "primary") ||
				(a.indexName < b.indexName ? -1 : a.indexName > b.indexName ? 1 : 0),
		);
	}

	override async getTableIndexes({
		tableName,
		db,
	}: {
		tableName: string;
		db: DatabaseSchemaType["db"];
	}): Promise<IndexInfoSchemaType[]> {
		return await this.listIndexes(await connector("mongodb").db(db), tableName);
	}

	override async createIndex(params: CreateIndexParamsSchemaType): Promise<void> {
		const { tableName, indexName, columns, isUnique, method, db } = params;

		try {
			if (method !== undefined)
				throw new HTTPException(400, { message: `Unsupported index method "${method}"` });

			const invalid = columns.find((path) =>
				path.split(".").some((segment) => segment === "" || segment.startsWith("$")),
			);

			if (invalid !== undefined)
				throw new HTTPException(400, { message: `Invalid field path "${invalid}"` });

			if (new Set(columns).size !== columns.length)
				throw new HTTPException(400, { message: "A field can appear only once in an index" });

			const mongoDb = await connector("mongodb").db(db);
			// MongoDB answers ok when the name and spec both match an existing index.
			const existing = await this.listIndexes(mongoDb, tableName);

			if (existing.some((index) => index.indexName === indexName))
				throw new HTTPException(409, {
					message: `Index "${indexName}" already exists on collection "${tableName}"`,
				});

			await mongoDb
				.collection(tableName)
				.createIndex(new Map(columns.map((path) => [path, 1])), {
					name: indexName,
					unique: isUnique,
				});
		} catch (e) {
			const code = (e as { code?: unknown }).code;

			if (e instanceof Error && typeof code === "number" && INDEX_CONFLICT_CODES.has(code))
				throw new HTTPException(409, { message: e.message, cause: e });
			throw e;
		}
	}

	override async dropIndex({
		tableName,
		indexName,
		db,
	}: DropIndexParamsSchemaType): Promise<void> {
		const mongoDb = await connector("mongodb").db(db);

		const index = (await this.listIndexes(mongoDb, tableName)).find(
			(candidate) => candidate.indexName === indexName,
		);

		if (!index)
			throw new HTTPException(404, {
				message: `Index "${indexName}" does not exist on collection "${tableName}"`,
			});

		if (index.kind === "primary")
			throw new HTTPException(400, {
				message: `Index "${indexName}" backs the primary key and cannot be dropped`,
			});
		await mongoDb.collection(tableName).dropIndex(indexName);
	}

	override async addRecord({
		db,
		params,
	}: {
		db: DatabaseSchemaType["db"];
		params: AddRecordSchemaType;
	}): Promise<{ insertedCount: number }> {
		const { tableName, data } = params;
		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);
		const result = await collection.insertOne(toInsertDoc(data));

		if (!result.insertedId) {
			throw new HTTPException(500, {
				message: `Failed to insert record into "${tableName}"`,
			});
		}

		return { insertedCount: 1 };
	}

	override async updateRecords({
		db,
		params,
	}: {
		db: DatabaseSchemaType["db"];
		params: UpdateRecordsSchemaType;
	}): Promise<{ updatedCount: number }> {
		const { tableName } = params;
		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);

		let totalUpdated = 0;
		const keyColumns = this.resolveKeyColumns(params).map((column) => column || "_id");

		const groups = this.groupUpdatesByKey(params.updates, keyColumns);

		for (const { keyValues, rowUpdates } of groups) {
			// MongoDB rejects $set on the immutable _id field, so surface it as a
			// client error instead of letting the driver fail mid-write.
			if (rowUpdates.some((update) => update.columnName === "_id")) {
				throw new HTTPException(400, {
					message: 'The "_id" field is immutable and cannot be updated.',
				});
			}

			const updateSet: Record<string, unknown> = {};

			for (const update of rowUpdates) updateSet[update.columnName] = update.value;

			const filter: Record<string, unknown> = {};
			keyColumns.forEach((column, i) => {
				const value = keyValues[i];
				filter[column] = column === "_id" ? coerceObjectId(value) : value;
			});

			const result = await collection.updateOne(filter, { $set: updateSet });

			if (result.matchedCount === 0) {
				throw new HTTPException(404, {
					message: `Record with ${this.describeKey(keyColumns, keyValues)} not found in "${tableName}"`,
				});
			}

			totalUpdated += result.modifiedCount;
		}

		return { updatedCount: totalUpdated };
	}

	override async deleteRecords(params: DeleteRecordParams): Promise<DeleteRecordResult> {
		const { tableName, primaryKeys, db } = params;
		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);
		const pkColumn = primaryKeys[0]?.columnName ?? "_id";

		const pkValues = primaryKeys.map((pk) =>
			pkColumn === "_id" ? coerceObjectId(pk.value) : pk.value,
		);

		const result = await collection.deleteMany({ [pkColumn]: { $in: pkValues } });

		return {
			deletedCount: result.deletedCount,
			fkViolation: false,
			relatedRecords: [],
		};
	}

	override async forceDeleteRecords(
		params: DeleteRecordParams,
	): Promise<{ deletedCount: number }> {
		const result = await this.deleteRecords(params);

		return { deletedCount: result.deletedCount };
	}

	override async bulkInsertRecords(
		params: BulkInsertRecordsParams,
	): Promise<BulkInsertResult> {
		const { tableName, records, db } = params;

		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(tableName);

		const result = await collection.insertMany(records.map(toInsertDoc), { ordered: false });

		return {
			success: true,
			message: `Successfully inserted ${result.insertedCount} record${result.insertedCount !== 1 ? "s" : ""}`,
			successCount: result.insertedCount,
			failureCount: records.length - result.insertedCount,
		};
	}

	override async executeQuery({
		query,
		db,
	}: {
		query: string;
		db: DatabaseSchemaType["db"];
	}): Promise<ExecuteQueryResult> {
		if (!query.trim()) {
			throw new HTTPException(400, { message: "Query is required" });
		}

		let payload: MongoQueryPayload;

		try {
			payload = JSON.parse(query) as MongoQueryPayload;
		} catch {
			throw new HTTPException(400, { message: "Mongo query must be valid JSON" });
		}

		if (!payload.collection || !payload.operation) {
			throw new HTTPException(400, {
				message: "Mongo query must include collection and operation",
			});
		}

		const mongoDb = await connector("mongodb").db(db);
		const collection = mongoDb.collection(payload.collection);

		const startTime = performance.now();
		let rows: Record<string, unknown>[] = [];
		let rowCount = 0;
		let message: string | undefined;

		switch (payload.operation) {
			case "find": {
				const filter = normalizeIdFilter(payload.filter ?? {});
				const cursor = collection.find(filter, payload.options ?? {});
				cursor.sort(payload.sort ?? buildSortStage([]));

				if (payload.skip) cursor.skip(payload.skip);

				if (payload.limit) cursor.limit(payload.limit);
				rows = await cursor.toArray();
				rowCount = rows.length;
				break;
			}

			case "aggregate": {
				rows = await collection
					.aggregate(payload.pipeline ?? [], payload.options ?? {})
					.toArray();
				rowCount = rows.length;
				break;
			}

			case "insertOne": {
				const doc = payload.document as Record<string, unknown> | undefined;

				if (!doc) throw new HTTPException(400, { message: "document is required" });
				const result = await collection.insertOne(doc);
				rowCount = result.insertedId ? 1 : 0;
				message = "OK";
				break;
			}

			case "insertMany": {
				const docs = payload.document as Record<string, unknown>[] | undefined;

				if (!Array.isArray(docs))
					throw new HTTPException(400, { message: "document array is required" });
				const result = await collection.insertMany(docs);
				rowCount = result.insertedCount;
				message = "OK";
				break;
			}

			case "updateOne": {
				const filter = normalizeIdFilter(payload.filter ?? {});

				if (!payload.update) throw new HTTPException(400, { message: "update is required" });

				const result = await collection.updateOne(
					filter,
					payload.update,
					payload.options ?? {},
				);

				rowCount = result.matchedCount;
				message = `OK (${result.modifiedCount} modified)`;
				break;
			}

			case "updateMany": {
				const filter = normalizeIdFilter(payload.filter ?? {});

				if (!payload.update) throw new HTTPException(400, { message: "update is required" });

				const result = await collection.updateMany(
					filter,
					payload.update,
					payload.options ?? {},
				);

				rowCount = result.matchedCount;
				message = `OK (${result.modifiedCount} modified)`;
				break;
			}

			case "deleteOne": {
				const filter = normalizeIdFilter(payload.filter ?? {});
				const result = await collection.deleteOne(filter, payload.options ?? {});
				rowCount = result.deletedCount;
				message = "OK";
				break;
			}

			case "deleteMany": {
				const filter = normalizeIdFilter(payload.filter ?? {});
				const result = await collection.deleteMany(filter, payload.options ?? {});
				rowCount = result.deletedCount;
				message = "OK";
				break;
			}

			case "count": {
				const filter = normalizeIdFilter(payload.filter ?? {});
				rowCount = await collection.countDocuments(filter);
				rows = [{ count: rowCount }];
				message = "OK";
				break;
			}

			default:
				throw new HTTPException(400, { message: "Unsupported Mongo operation" });
		}

		const duration = performance.now() - startTime;
		const normalizedRows = rows.map((row) => normalizeDoc(row));
		const columns = normalizedRows[0] ? Object.keys(normalizedRows[0]) : [];

		return { columns, rows: normalizedRows, rowCount, duration, message };
	}
}
