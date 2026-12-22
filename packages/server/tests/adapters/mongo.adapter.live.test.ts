/**
 * The MongoDB adapter against a real server: what field changes leave in the collection's
 * `$jsonSchema` validator, and what the grid, export, bulk insert and runner read and write.
 *
 * Failure modes it covers:
 * - the edit-column form sends back the type label `getTableColumns` gave a field (`numeric`,
 *   `text`, `json`, `timestamptz`, `boolean`) and the validator rejects it as no BSON type;
 * - a type that is no BSON type reaches the server instead of answering 400;
 * - changing a field downgrades the collection's validationAction from "error" to "warn";
 * - dropping or renaming a required field of a collection db-studio created is refused by its
 *   own validator, or leaves the old name in the validator's properties and required list;
 * - dropping or renaming a field wipes the validator's query-operator rules next to `$jsonSchema`
 *   (collMod replaces the whole validator), or turns a validator without `$jsonSchema` into one;
 * - dropping a field of a collection that does not exist answers anything but 404;
 * - creating a collection whose fields are all nullable sends an empty `required`, which the
 *   server refuses;
 * - a BSON wrapper (ObjectId, Decimal128) or a field first sampled as null is labeled `text`, so
 *   saving the edit-column form unchanged makes the validator demand a string and refuse the
 *   field's own values;
 * - a BSON wrapper shows as junk in the grid, or a new field's default is written in another
 *   type than the field's;
 * - a grid `_id` naming an ObjectId is stored as a string, or a filter value misses the same
 *   value held as text or as a number or ObjectId;
 * - a document whose `_id` is 0 is inserted and then answered as a failed insert;
 * - paging ignores the requested order or skips and repeats documents on ties, or a large
 *   collection's count is not flagged as an estimate;
 * - a bulk insert with one refused record answers for all, export stops at 10,000 documents
 *   or answers a missing collection, or a runner payload of the wrong shape reaches the driver.
 *
 * It uses a scratch database of its own run on the MongoDB at MONGO_TEST_URL (a server URL, such as
 * mongodb://127.0.0.1:27017 for the `bun run init-db:mongo` container) and drops it after each
 * test. Without MONGO_TEST_URL it is skipped.
 */
import { randomUUID } from "node:crypto";
import {
	Binary,
	Code,
	type CollectionInfo,
	Decimal128,
	Long,
	MongoClient,
	ObjectId,
	Timestamp,
} from "mongodb";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { MongoAdapter } from "@/adapters/mongo/mongo.adapter.js";
import {
	closeAllConnections,
	createConnection,
	registerConnection,
} from "@/open-connections.js";
import { pageOf } from "../page.js";

const MONGO_URL = process.env.MONGO_TEST_URL;

// One per run, so a run never drops the collections another run is using.
const DB = `dbstudio_test_${randomUUID().slice(0, 8)}`;
const COLLECTION = "people";

let raw: MongoClient;

const collectionOptions = async () => {
	const [info] = await raw
		.db(DB)
		.listCollections<CollectionInfo>({ name: COLLECTION })
		.toArray();

	return {
		validator: info?.options?.validator,
		validationAction: info?.options?.validationAction,
	};
};

describe.skipIf(!MONGO_URL)("MongoAdapter against a real MongoDB", () => {
	const adapter = new MongoAdapter();

	beforeAll(async () => {
		raw = await new MongoClient(MONGO_URL ?? "", { serverSelectionTimeoutMS: 5000 }).connect();

		const url = new URL(MONGO_URL ?? "");
		url.pathname = `/${DB}`;
		registerConnection("mongo-live-test", createConnection(url.toString()));
	});

	afterAll(async () => {
		await raw.close();
		await closeAllConnections();
	});

	beforeEach(async () => {
		await adapter.createTable({
			db: DB,
			tableData: {
				tableName: COLLECTION,
				fields: [
					{ columnName: "name", columnType: "string" },
					{ columnName: "age", columnType: "int" },
					{ columnName: "profile", columnType: "object" },
					{ columnName: "born", columnType: "date" },
					{ columnName: "active", columnType: "bool" },
				].map((field) => ({
					...field,
					isPrimaryKey: false,
					isNullable: false,
					isUnique: false,
					isIdentity: false,
					isArray: false,
				})),
			},
		});
		await raw
			.db(DB)
			.collection(COLLECTION)
			.insertOne({
				name: "Ada",
				age: 36,
				profile: { city: "London" },
				born: new Date("1815-12-10T00:00:00Z"),
				active: true,
			});
	});

	afterEach(async () => {
		await raw.db(DB).dropDatabase();
	});

	it("takes back each type label getTableColumns gives a field", async () => {
		const columns = await adapter.getTableColumns({ db: DB, tableName: COLLECTION });
		const label = (name: string) => columns.find((c) => c.columnName === name)?.dataTypeLabel;

		expect(columns.map((c) => [c.columnName, c.dataTypeLabel])).toEqual([
			["_id", "objectId"],
			["name", "text"],
			["age", "numeric"],
			["profile", "json"],
			["born", "timestamptz"],
			["active", "boolean"],
		]);

		for (const columnName of ["name", "age", "profile", "born", "active"]) {
			await adapter.alterColumn({
				db: DB,
				tableName: COLLECTION,
				columnName,
				columnType: label(columnName) ?? "",
				isNullable: false,
			});
		}

		const { validator, validationAction } = await collectionOptions();

		expect(validator.$jsonSchema.properties).toEqual({
			name: { bsonType: "string" },
			age: { bsonType: "number" },
			profile: { bsonType: "object" },
			born: { bsonType: "date" },
			active: { bsonType: "bool" },
		});
		expect(validationAction).toBe("error");
		// "number" accepts every numeric BSON type, so a double still passes the validator.
		await expect(
			raw
				.db(DB)
				.collection(COLLECTION)
				.updateOne({}, { $set: { age: 36.5 } }),
		).resolves.toMatchObject({ modifiedCount: 1 });
		await expect(
			raw
				.db(DB)
				.collection(COLLECTION)
				.updateOne({}, { $set: { age: "old" } }),
		).rejects.toMatchObject({ code: 121 });
	});

	it("labels BSON wrappers and fields first seen null so the label saves back unchanged", async () => {
		const owner = new ObjectId();
		const people = raw.db(DB).collection(COLLECTION);

		await people.updateOne(
			{},
			{ $set: { owner, price: Decimal128.fromString("9.99"), rank: null } },
		);
		await people.insertOne({
			name: "Bob",
			age: 40,
			profile: {},
			born: new Date("1990-01-01T00:00:00Z"),
			active: false,
			rank: 3,
		});

		const columns = await adapter.getTableColumns({ db: DB, tableName: COLLECTION });
		const label = (name: string) => columns.find((c) => c.columnName === name)?.dataTypeLabel;

		expect(["owner", "price", "rank"].map(label)).toEqual(["objectId", "decimal", "numeric"]);

		for (const columnName of ["owner", "price", "rank"]) {
			await adapter.alterColumn({
				db: DB,
				tableName: COLLECTION,
				columnName,
				columnType: label(columnName) ?? "",
				isNullable: true,
			});
		}

		const { validator } = await collectionOptions();

		expect(validator.$jsonSchema.properties).toMatchObject({
			owner: { bsonType: ["objectId", "null"] },
			price: { bsonType: ["decimal", "null"] },
			rank: { bsonType: ["number", "null"] },
		});
		await expect(
			people.updateOne({ owner }, { $set: { owner: new ObjectId(), rank: 1 } }),
		).resolves.toMatchObject({ modifiedCount: 1 });
	});

	it("answers 400 for a type that is no BSON type", async () => {
		await expect(
			adapter.alterColumn({
				db: DB,
				tableName: COLLECTION,
				columnName: "age",
				columnType: "integer",
				isNullable: false,
			}),
		).rejects.toMatchObject({ status: 400 });
		await expect(
			adapter.addColumn({
				db: DB,
				tableName: COLLECTION,
				columnName: "score",
				columnType: "varchar",
				isPrimaryKey: false,
				isNullable: true,
				isUnique: false,
				isIdentity: false,
				isArray: false,
			}),
		).rejects.toMatchObject({ status: 400 });
		expect(
			await raw
				.db(DB)
				.collection(COLLECTION)
				.findOne({}, { projection: { _id: 0 } }),
		).not.toHaveProperty("score");
	});

	it("drops a required field from the documents and the validator", async () => {
		await adapter.deleteColumn({ db: DB, tableName: COLLECTION, columnName: "age" });

		const { validator, validationAction } = await collectionOptions();

		expect(Object.keys(validator.$jsonSchema.properties)).toEqual([
			"name",
			"profile",
			"born",
			"active",
		]);
		expect(validator.$jsonSchema.required).toEqual(["name", "profile", "born", "active"]);
		expect(validationAction).toBe("error");
		expect(await raw.db(DB).collection(COLLECTION).findOne({})).not.toHaveProperty("age");
	});

	it("renames a required field in the documents and the validator", async () => {
		await adapter.renameColumn({
			db: DB,
			tableName: COLLECTION,
			columnName: "age",
			newColumnName: "years",
		});

		const { validator, validationAction } = await collectionOptions();

		expect(validator.$jsonSchema.properties).not.toHaveProperty("age");
		expect(validator.$jsonSchema.properties.years).toEqual({ bsonType: "int" });
		expect(validator.$jsonSchema.required).toContain("years");
		expect(validator.$jsonSchema.required).not.toContain("age");
		expect(validationAction).toBe("error");
		expect(await raw.db(DB).collection(COLLECTION).findOne({})).toMatchObject({ years: 36 });
	});

	it("keeps the validator's query-operator rules when a field is dropped or renamed", async () => {
		const status = { $in: ["active", "archived"] };
		const { validator } = await collectionOptions();

		await raw
			.db(DB)
			.collection(COLLECTION)
			.updateOne({}, { $set: { status: "active" } });
		await raw.db(DB).command({ collMod: COLLECTION, validator: { ...validator, status } });
		await adapter.deleteColumn({ db: DB, tableName: COLLECTION, columnName: "age" });
		await adapter.renameColumn({
			db: DB,
			tableName: COLLECTION,
			columnName: "name",
			newColumnName: "title",
		});

		const after = await collectionOptions();

		expect(after.validator.status).toEqual(status);
		expect(after.validator.$jsonSchema.properties).toHaveProperty("title");
		expect(after.validator.$jsonSchema.properties).not.toHaveProperty("age");

		await raw.db(DB).createCollection("orders", { validator: { status } });
		await raw.db(DB).collection("orders").insertOne({ status: "active", note: "x" });
		await adapter.deleteColumn({ db: DB, tableName: "orders", columnName: "note" });

		const [orders] = await raw
			.db(DB)
			.listCollections<CollectionInfo>({ name: "orders" })
			.toArray();

		expect(orders?.options?.validator).toEqual({ status });
	});

	it("answers 404 when dropping a field of a missing collection", async () => {
		await expect(
			adapter.deleteColumn({ db: DB, tableName: "missing", columnName: "age" }),
		).rejects.toMatchObject({ status: 404 });
	});

	it("shows BSON wrapper values as their text in the grid", async () => {
		await raw
			.db(DB)
			.collection("values")
			.insertOne({
				_id: 1 as never,
				price: Decimal128.fromString("9.99"),
				pattern: /ab+c/i,
				blob: new Binary(Buffer.from("hi")),
				stamp: new Timestamp({ t: 1700000000, i: 1 }),
				big: Long.fromString("9007199254740993"),
				code: new Code("x => x"),
			});

		const { data } = await adapter.getTableData(
			pageOf({ db: DB, tableName: "values", limit: 50 }),
		);

		expect(data).toEqual([
			{
				_id: 1,
				price: "9.99",
				pattern: "/ab+c/i",
				blob: "aGk=",
				stamp: "Timestamp({ t: 1700000000, i: 1 })",
				big: "9007199254740993",
				code: "x => x",
			},
		]);
	});

	it("stores a grid _id that names an ObjectId as that ObjectId, so the row stays editable", async () => {
		const id = new ObjectId();

		await adapter.addRecord({
			db: DB,
			tableName: "things",
			data: { _id: id.toHexString(), name: "a" },
		});

		expect(await raw.db(DB).collection("things").findOne({ _id: id })).toMatchObject({
			name: "a",
		});
		await expect(
			adapter.deleteRecords({
				db: DB,
				tableName: "things",
				primaryKeys: [{ columnName: "_id", value: id.toHexString() }],
			}),
		).resolves.toMatchObject({ deletedCount: 1 });
	});

	it("refuses a delete keyed on a field other than _id instead of deleting every match", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertMany([{ status: "active" }, { status: "active" }]);

		await expect(
			adapter.deleteRecords({
				db: DB,
				tableName: "things",
				primaryKeys: [{ columnName: "status", value: "active" }],
			}),
		).rejects.toMatchObject({ status: 400 });
		expect(await raw.db(DB).collection("things").countDocuments()).toBe(2);
	});

	it("adds a document whose _id is 0", async () => {
		await expect(
			adapter.addRecord({ db: DB, tableName: "things", data: { _id: 0, name: "zero" } }),
		).resolves.toEqual({ insertedCount: 1 });

		expect(
			await raw.db(DB).collection<{ _id: number }>("things").findOne({ _id: 0 }),
		).toMatchObject({
			name: "zero",
		});
	});

	it("matches a filter value as text and as each value it reads as", async () => {
		const id = new ObjectId();

		await raw
			.db(DB)
			.collection("things")
			.insertMany([
				{ _id: 1 as never, code: "123", ref: id.toHexString() },
				{ _id: 2 as never, code: 123, ref: id },
				{ _id: 3 as never, code: "abc", ref: null },
			]);

		const matching = async (columnName: string, value: string) =>
			(
				await adapter.getTableData(
					pageOf({
						db: DB,
						tableName: "things",
						limit: 50,
						filters: [{ columnName, operator: "=", value }],
					}),
				)
			).data.map((row) => row._id);

		expect(await matching("code", "123")).toEqual([1, 2]);
		expect(await matching("ref", id.toHexString())).toEqual([1, 2]);
	});

	it("writes a new field's default in the field's own type", async () => {
		const add = (columnName: string, columnType: string, defaultValue: string) =>
			adapter.addColumn({
				db: DB,
				tableName: COLLECTION,
				columnName,
				columnType,
				defaultValue,
				isPrimaryKey: false,
				isNullable: true,
				isUnique: false,
				isIdentity: false,
				isArray: false,
			});

		await add("code", "string", "123");
		await add("score", "int", "7");
		await expect(add("level", "int", "high")).rejects.toMatchObject({ status: 400 });

		expect(
			await raw
				.db(DB)
				.collection(COLLECTION)
				.findOne({}, { projection: { _id: 0, code: 1, score: 1, level: 1 } }),
		).toEqual({ code: "123", score: 7 });
	});

	it("orders pages by _id in the requested order when nothing is sorted", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertMany([1, 2, 3, 4, 5].map((n) => ({ _id: n as never })));

		const { data } = await adapter.getTableData(
			pageOf({
				db: DB,
				tableName: "things",
				limit: 2,
				order: "desc",
			}),
		);

		expect(data.map((row) => row._id)).toEqual([5, 4]);
	});

	it("pages a sort with ties showing every document exactly once", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertMany(Array.from({ length: 45 }, (_, n) => ({ _id: n as never, group: n % 2 })));

		const seen: unknown[] = [];
		let cursor: string | undefined;

		do {
			const { data, meta } = await adapter.getTableData(
				pageOf({
					db: DB,
					tableName: "things",
					limit: 10,
					cursor,
					sort: [{ columnName: "group", direction: "asc" }],
				}),
			);

			seen.push(...data.map((row) => row._id));
			cursor = meta.nextCursor ?? undefined;
		} while (cursor);

		expect(seen).toHaveLength(45);
		expect(new Set(seen).size).toBe(45);
	});

	it("reports the estimate as the count of a collection past the exact-count limit", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertMany(Array.from({ length: 50_000 }, (_, n) => ({ n })));

		const tables = await adapter.getTablesList(DB);

		const { meta } = await adapter.getTableData(
			pageOf({ db: DB, tableName: "things", limit: 1 }),
		);

		expect(tables.find((table) => table.tableName === "things")).toMatchObject({
			rowCount: 50_000,
			rowCountEstimated: true,
		});
		expect(meta).toMatchObject({ total: 50_000, totalEstimated: true });
		expect(tables.find((table) => table.tableName === COLLECTION)).not.toHaveProperty(
			"rowCountEstimated",
		);
	});

	it("reports which records of a bulk insert were refused and keeps the rest", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertOne({ _id: 2 as never });

		const result = await adapter.bulkInsertRecords({
			db: DB,
			tableName: "things",
			records: [{ _id: 1 }, { _id: 2 }, { _id: 3 }],
		});

		expect(result).toMatchObject({ success: false, successCount: 2, failureCount: 1 });
		expect(result.errors?.map((error) => error.recordIndex)).toEqual([1]);
		expect(await raw.db(DB).collection("things").countDocuments()).toBe(3);
	});

	it("exports every document of a collection, and 404 for a missing one", async () => {
		await raw
			.db(DB)
			.collection("things")
			.insertMany(Array.from({ length: 10_001 }, (_, n) => ({ n })));

		const { rows } = await adapter.exportTableData({ db: DB, tableName: "things" });

		expect(rows).toHaveLength(10_001);
		await expect(
			adapter.exportTableData({ db: DB, tableName: "missing" }),
		).rejects.toMatchObject({ status: 404 });
	});

	it("answers 400 for a runner payload of the wrong shape", async () => {
		await expect(
			adapter.executeQuery({
				db: DB,
				query: JSON.stringify({ collection: COLLECTION, operation: "find", limit: "ten" }),
			}),
		).rejects.toMatchObject({ status: 400 });
	});

	it("creates a collection whose fields are all nullable", async () => {
		await adapter.createTable({
			db: DB,
			tableData: {
				tableName: "optional",
				fields: [
					{
						columnName: "note",
						columnType: "string",
						isPrimaryKey: false,
						isNullable: true,
						isUnique: false,
						isIdentity: false,
						isArray: false,
					},
				],
			},
		});

		const [info] = await raw
			.db(DB)
			.listCollections<CollectionInfo>({ name: "optional" })
			.toArray();

		expect(info?.options?.validator).toEqual({
			$jsonSchema: {
				bsonType: "object",
				properties: { note: { bsonType: "string" } },
				additionalProperties: true,
			},
		});
	});
});
