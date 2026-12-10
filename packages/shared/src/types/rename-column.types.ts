import { z } from "zod";
import type { tableQuerySchema } from "./database.types.js";
import type { deleteColumnParamSchema } from "./delete-column.types.js";

export const renameColumnSchema = z.object({
	newColumnName: z.string("New column name is required"),
});

export type RenameColumnSchemaType = z.infer<typeof renameColumnSchema>;

export type RenameColumnParamsSchemaType = RenameColumnSchemaType &
	z.infer<typeof tableQuerySchema> &
	z.infer<typeof deleteColumnParamSchema>;
