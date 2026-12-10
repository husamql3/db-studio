import { z } from "zod";
import { tableQuerySchema } from "./database.types.js";
import type { DeleteRecordResult } from "./delete-record.types.js";

/** The query of a table or column drop: `cascade=true` also drops what depends on it. */
export const dropQuerySchema = tableQuerySchema.extend({
	cascade: z
		.string()
		.optional()
		.transform((val) => val === "true"),
});

export type DeleteTableParams = {
	tableName: string;
	schemaName?: string;
	db: string;
	cascade?: boolean;
};

/** A dropped table reports the rows it held, or the rows that refer to them. */
export type DeleteTableResult = DeleteRecordResult;
