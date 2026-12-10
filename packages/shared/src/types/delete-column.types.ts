import { z } from "zod";
import type { tableQuerySchema } from "./database.types.js";

export const deleteColumnParamSchema = z.object({
	tableName: z.string("Table name is required"),
	columnName: z.string("Column name is required"),
});

export type DeleteColumnParamsSchemaType = z.infer<typeof deleteColumnParamSchema> &
	z.infer<typeof tableQuerySchema> & { cascade?: boolean };
