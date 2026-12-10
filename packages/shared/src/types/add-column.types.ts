import type { z } from "zod";
import type { FieldDataType } from "./create-table.types.js";
import type { tableNameSchema, tableQuerySchema } from "./database.types.js";

export type AddColumnParamsSchemaType = FieldDataType &
	z.infer<typeof tableQuerySchema> &
	z.infer<typeof tableNameSchema>;
