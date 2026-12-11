import { z } from "zod";

export const updateRecordsSchema = z.object({
	tableName: z.string("Table name is required"),
	/** The columns each record is matched on: every column of its primary key. */
	primaryKeys: z
		.array(z.string().min(1))
		.min(1, "At least one primary key column is required"),
	updates: z
		.array(
			z.object(
				{
					rowData: z.record(z.string("Column name is required"), z.any()),
					columnName: z.string("Column name is required"),
					value: z.any(),
					/** Sets the column to its declared default; `value` is ignored. */
					useDefault: z.boolean().optional(),
				},
				{
					message: "Each update must have a row data, column name, and value.",
				},
			),
		)
		.min(1, "At least one update is required"),
});

export type UpdateRecordsSchemaType = z.infer<typeof updateRecordsSchema>;
