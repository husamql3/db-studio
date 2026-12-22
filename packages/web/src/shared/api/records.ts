import type {
	AddRecordSchemaType,
	BaseResponse,
	BulkInsertRecordsSchemaType,
	BulkInsertResult,
	DeleteRecordResult,
	DeleteRecordSchemaType,
	UpdateRecordsSchemaType,
} from "@db-studio/shared/types";
import { api } from "./client";

/** A record's values as written, by column name; NULL is null. */
export type RecordValues = Record<string, unknown>;

export const createRecord = ({
	tableName,
	schemaName,
	data,
	db,
}: {
	tableName: string;
	schemaName?: string;
	data: RecordValues;
	db?: string | null;
}) =>
	api.post<BaseResponse<string>>(
		"/records",
		{ tableName, data } satisfies AddRecordSchemaType,
		{ params: { db, schemaName } },
	);

export const updateRecords = ({
	tableName,
	schemaName,
	updates,
	primaryKeys,
	db,
}: {
	tableName: string;
	schemaName?: string;
	updates: UpdateRecordsSchemaType["updates"];
	primaryKeys: UpdateRecordsSchemaType["primaryKeys"];
	db?: string | null;
}) =>
	api.patch<BaseResponse<string>>(
		"/records",
		{ tableName, updates, primaryKeys } satisfies UpdateRecordsSchemaType,
		{ params: { db, schemaName } },
	);

export const bulkInsertRecords = ({
	tableName,
	schemaName,
	records,
	db,
}: {
	tableName: string;
	schemaName?: string;
	records: Record<string, unknown>[];
	db?: string | null;
}) =>
	api.post<BaseResponse<BulkInsertResult>>(
		"/records/bulk",
		{ tableName, records } satisfies BulkInsertRecordsSchemaType,
		{ params: { db, schemaName } },
	);

export const deleteRecords = ({
	tableName,
	schemaName,
	primaryKeys,
	force,
	db,
}: {
	tableName: string;
	schemaName?: string;
	primaryKeys: DeleteRecordSchemaType["primaryKeys"];
	force?: boolean;
	db?: string | null;
}) =>
	api.delete<BaseResponse<DeleteRecordResult>>(force ? "/records/force" : "/records", {
		data: { tableName, primaryKeys } satisfies DeleteRecordSchemaType,
		params: { db, schemaName },
	});
