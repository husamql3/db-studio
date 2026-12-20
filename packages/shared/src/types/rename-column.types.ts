import { z } from "zod";

export const renameColumnSchema = z.object({
	newColumnName: z.string("New column name is required"),
});

export type RenameColumnSchemaType = z.infer<typeof renameColumnSchema>;
