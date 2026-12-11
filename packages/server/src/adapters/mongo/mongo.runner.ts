import type { DatabaseSchemaType, ExecuteQueryResult } from "@db-studio/shared/types";
import type { Collection, Document } from "mongodb";
import { z } from "zod";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";
import { toRow } from "./mongo.bson.js";
import { withObjectIds } from "./object-id.js";

const document = z.record(z.string(), z.unknown());
const filter = document.default({}).transform(withObjectIds);
const options = document.default({});
const count = z.number().int().nonnegative();
const direction = z.union([z.literal(1), z.literal(-1), z.enum(["asc", "desc"])]);

/** The runner's JSON payload: one operation on one collection, with the fields that operation reads. */
const mongoQuerySchema = z.discriminatedUnion("operation", [
	z.object({
		collection: z.string().min(1),
		operation: z.literal("find"),
		filter,
		options,
		sort: z.record(z.string(), direction).optional(),
		skip: count.optional(),
		limit: count.optional(),
	}),
	z.object({
		collection: z.string().min(1),
		operation: z.literal("aggregate"),
		pipeline: z.array(document),
		options,
	}),
	z.object({
		collection: z.string().min(1),
		operation: z.literal("insertOne"),
		document: document.transform(withObjectIds),
	}),
	z.object({
		collection: z.string().min(1),
		operation: z.literal("insertMany"),
		document: z.array(document.transform(withObjectIds)).min(1),
	}),
	z.object({
		collection: z.string().min(1),
		operation: z.literal(["updateOne", "updateMany"]),
		filter,
		update: z.union([document, z.array(document)]),
		options,
	}),
	z.object({
		collection: z.string().min(1),
		operation: z.literal(["deleteOne", "deleteMany"]),
		filter,
		options,
	}),
	z.object({ collection: z.string().min(1), operation: z.literal("count"), filter }),
]);

type MongoQuery = z.output<typeof mongoQuerySchema>;

/** The operations the runner's payload can name. */
export const MONGO_OPERATIONS = mongoQuerySchema.options.flatMap((option) => [
	...option.shape.operation.values,
]);

interface Outcome {
	rows?: Document[];
	rowCount: number;
	message?: string;
}

const run = async (collection: Collection, query: MongoQuery): Promise<Outcome> => {
	switch (query.operation) {
		case "find": {
			const cursor = collection.find(query.filter, query.options);

			if (query.sort) cursor.sort(query.sort);

			if (query.skip) cursor.skip(query.skip);

			if (query.limit) cursor.limit(query.limit);
			const rows = await cursor.toArray();

			return { rows, rowCount: rows.length };
		}

		case "aggregate": {
			const rows = await collection.aggregate(query.pipeline, query.options).toArray();

			return { rows, rowCount: rows.length };
		}

		case "insertOne":
			await collection.insertOne(query.document);

			return { rowCount: 1, message: "OK" };
		case "insertMany": {
			const { insertedCount } = await collection.insertMany(query.document);

			return { rowCount: insertedCount, message: "OK" };
		}

		case "updateOne":
		case "updateMany": {
			const { matchedCount, modifiedCount } =
				query.operation === "updateOne"
					? await collection.updateOne(query.filter, query.update, query.options)
					: await collection.updateMany(query.filter, query.update, query.options);

			return { rowCount: matchedCount, message: `OK (${modifiedCount} modified)` };
		}

		case "deleteOne":
		case "deleteMany": {
			const { deletedCount } =
				query.operation === "deleteOne"
					? await collection.deleteOne(query.filter, query.options)
					: await collection.deleteMany(query.filter, query.options);

			return { rowCount: deletedCount, message: "OK" };
		}

		case "count": {
			const total = await collection.countDocuments(query.filter);

			return { rows: [{ count: total }], rowCount: total, message: "OK" };
		}
	}
};

/** Runs the runner's JSON `query`; 400 when it is no valid payload. */
export const runQuery = async (
	db: DatabaseSchemaType["db"],
	query: string,
): Promise<ExecuteQueryResult> => {
	let json: unknown;

	try {
		json = JSON.parse(query);
	} catch {
		throw new HTTPException(400, { message: "Mongo query must be valid JSON" });
	}

	const parsed = mongoQuerySchema.safeParse(json);

	if (!parsed.success)
		throw new HTTPException(400, {
			message: `Invalid Mongo query: ${z.prettifyError(parsed.error)}`,
		});

	const collection = (await connector("mongodb").db(db)).collection(parsed.data.collection);
	const startTime = performance.now();
	const { rows = [], rowCount, message } = await run(collection, parsed.data);
	const shown = rows.map(toRow);

	return {
		columns: shown[0] ? Object.keys(shown[0]) : [],
		rows: shown,
		rowCount,
		duration: performance.now() - startTime,
		message,
	};
};
