import { z } from "zod";

export const alterColumnSchema = z.object({
	columnType: z.string("Column type is required"),
	isNullable: z.boolean(),
	defaultValue: z.string().nullable().optional(),
});

export type AlterColumnSchemaType = z.infer<typeof alterColumnSchema>;
