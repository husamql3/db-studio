import type { DeleteRecordResult } from "@db-studio/shared/types";
import type { DeleteRecordParams } from "@/adapters/adapter.interface.js";
import { BaseAdapter } from "./base.adapter.js";

/** An engine without foreign keys: no reference keeps a row, so a force delete is a delete. */
export abstract class ForeignKeyFreeAdapter extends BaseAdapter {
	/** Deletes the rows `params` names; how many it deleted. */
	protected abstract deleteRows(params: DeleteRecordParams): Promise<number>;

	override async deleteRecords(params: DeleteRecordParams): Promise<DeleteRecordResult> {
		return {
			deletedCount: await this.deleteRows(params),
			fkViolation: false,
			relatedRecords: [],
		};
	}

	override async forceDeleteRecords(
		params: DeleteRecordParams,
	): Promise<{ deletedCount: number }> {
		return { deletedCount: await this.deleteRows(params) };
	}
}
