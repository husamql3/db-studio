import { z } from "zod";

export const deleteRecordSchema = z.object({
	tableName: z.string("Table name is required"),
	primaryKeys: z
		.array(
			z.object({
				columnName: z.string("Column name is required"),
				value: z.any(),
			}),
		)
		.min(1, "At least one primary key is required"),
});

export type DeleteRecordSchemaType = z.infer<typeof deleteRecordSchema>;

/** What deleting rows or dropping a table removed, or the rows that refer to them. */
export type DeleteRecordResult = {
	deletedCount: number;
	fkViolation: boolean;
	relatedRecords: RelatedRecord[];
};

export type RelatedRecord = {
	tableName: string;
	columnName: string;
	constraintName: string;
	records: Array<Record<string, unknown>>;
};
