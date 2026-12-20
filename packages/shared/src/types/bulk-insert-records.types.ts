import { z } from "zod";

export type BulkInsertResult = {
	success: boolean;
	message: string;
	successCount: number;
	failureCount: number;
	errors?: Array<{ recordIndex: number; error: string }>;
};

export const bulkInsertRecordsSchema = z.object({
	tableName: z.string().min(1, "Table name is required"),
	records: z.array(z.record(z.string(), z.any())).min(1, "At least one record is required"),
});

export type BulkInsertRecordsSchemaType = z.infer<typeof bulkInsertRecordsSchema>;
