import { z } from "zod";

export const renameTableSchema = z.object({
	newTableName: z
		.string("New table name is required")
		.trim()
		.min(1, "New table name is required"),
});

export type RenameTableSchemaType = z.infer<typeof renameTableSchema>;
