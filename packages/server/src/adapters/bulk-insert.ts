import type { BulkInsertResult } from "@db-studio/shared/types";

export interface RecordError {
	recordIndex: number;
	error: string;
}

/** The answer to a bulk insert that wrote every record. */
export const bulkInserted = (count: number): BulkInsertResult => ({
	success: true,
	message: `Successfully inserted ${count} record${count !== 1 ? "s" : ""}`,
	successCount: count,
	failureCount: 0,
});

/** The answer to a bulk insert of `total` records that wrote every one but the `failed`. */
export const bulkInsertOutcome = (total: number, failed: RecordError[]): BulkInsertResult =>
	failed.length === 0
		? bulkInserted(total)
		: {
				success: false,
				message: `Inserted ${total - failed.length} of ${total} record${total === 1 ? "" : "s"}`,
				successCount: total - failed.length,
				failureCount: failed.length,
				errors: failed,
			};
