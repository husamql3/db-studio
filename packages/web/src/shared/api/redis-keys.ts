import {
	type BaseResponse,
	type CreateKeySchemaType,
	type DeleteKeyResultSchemaType,
	type KeyActionSchemaType,
	type KeyDetailsQuerySchemaType,
	type KeyDetailsResultSchemaType,
	type KeyRawResultSchemaType,
	type KeyScanResultSchemaType,
	type KeyWriteResultSchemaType,
	type RedisKeyTypeSchemaType,
	KEY_RAW_CHUNK_BYTES,
	redisKeyParam,
} from "@db-studio/shared/types";
import { api } from "./client";

interface ScanRedisKeysParams {
	db?: string | null;
	cursor?: string;
	limit?: number;
	search?: string;
	exactPattern?: boolean;
	type?: Exclude<RedisKeyTypeSchemaType, "unknown">;
}

export const scanRedisKeys = (params: ScanRedisKeysParams) =>
	api.get<BaseResponse<KeyScanResultSchemaType>>("/keys", { params });

export const getRedisKey = ({
	db,
	key,
	cursor,
	limit,
	full,
	direction,
}: {
	db?: string | null;
	key: string;
	cursor?: string;
	limit?: number;
	full?: boolean;
	direction?: KeyDetailsQuerySchemaType["direction"];
}) =>
	api.get<BaseResponse<KeyDetailsResultSchemaType>>(`/keys/${redisKeyParam(key)}`, {
		params: { db, cursor, limit, full, direction },
	});

export const getRedisStringChunk = ({
	db,
	key,
	offset,
	expectedRevision,
}: {
	db?: string | null;
	key: string;
	offset: number;
	expectedRevision: string;
}) =>
	api.get<BaseResponse<KeyRawResultSchemaType>>(`/keys/${redisKeyParam(key)}/raw`, {
		params: { db, offset, limit: KEY_RAW_CHUNK_BYTES, expectedRevision },
	});

export const createRedisKey = ({
	db,
	data,
}: {
	db?: string | null;
	data: CreateKeySchemaType;
}) => api.post<BaseResponse<KeyWriteResultSchemaType>>("/keys", data, { params: { db } });

export const applyRedisKeyAction = ({
	db,
	key,
	data,
}: {
	db?: string | null;
	key: string;
	data: KeyActionSchemaType;
}) =>
	api.post<BaseResponse<KeyWriteResultSchemaType>>(
		`/keys/${redisKeyParam(key)}/actions`,
		data,
		{
			params: { db },
		},
	);

export const deleteRedisKey = ({
	db,
	key,
	expectedRevision,
	force = false,
}: {
	db?: string | null;
	key: string;
	expectedRevision: string;
	force?: boolean;
}) =>
	api.delete<BaseResponse<DeleteKeyResultSchemaType>>(`/keys/${redisKeyParam(key)}`, {
		params: { db, expectedRevision, force },
	});
