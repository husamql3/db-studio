import { z } from "zod";
import type { tableQuerySchema } from "./database.types.js";
import type { deleteColumnParamSchema } from "./delete-column.types.js";

export const alterColumnSchema = z.object({
	columnType: z.string("Column type is required"),
	isNullable: z.boolean(),
	defaultValue: z.string().nullable().optional(),
});

export type AlterColumnSchemaType = z.infer<typeof alterColumnSchema>;

export type AlterColumnParamsSchemaType = AlterColumnSchemaType &
	z.infer<typeof tableQuerySchema> &
	z.infer<typeof deleteColumnParamSchema>;
