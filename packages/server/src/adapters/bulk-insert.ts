import type { BulkInsertResult } from "@db-studio/shared/types";
import { bulkInserted } from "./base.adapter.js";

export interface RecordError {
	recordIndex: number;
	error: string;
}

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
