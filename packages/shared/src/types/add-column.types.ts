import type { z } from "zod";
import { fieldDataSchema } from "./create-table.types.js";
import { tableNameSchema, tableQuerySchema } from "./database.types.js";

export const addColumnParamsSchema = fieldDataSchema.extend({
	...tableQuerySchema.shape,
	...tableNameSchema.shape,
});

export type AddColumnParamsSchemaType = z.infer<typeof addColumnParamsSchema>;
