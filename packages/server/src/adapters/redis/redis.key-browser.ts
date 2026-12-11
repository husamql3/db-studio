import { createHash, randomBytes } from "node:crypto";
import {
	KEY_STRING_FULL_BYTES,
	redisBytesText,
	redisKeyFromParam,
	redisKeyTypeSchema,
	type CreateKeySchemaType,
	type DeleteKeyQuerySchemaType,
	type DeleteKeyResultSchemaType,
	type EncodedRedisValueSchemaType,
	type KeyActionSchemaType,
	type KeyDetailsQuerySchemaType,
	type KeyDetailsResultSchemaType,
	type KeyRawQuerySchemaType,
	type KeyRawResultSchemaType,
	type KeyScanQuerySchemaType,
	type KeyScanResultSchemaType,
	type KeyWriteResultSchemaType,
	type RedisKeyType,
	type RedisKeyTypeSchemaType,
} from "@db-studio/shared/types";
import type { Redis } from "ioredis";
import { z } from "zod";
import type { DbParams } from "@/adapters/adapter.interface.js";
import { HTTPException } from "@/http-exception.js";
import {
	createValue,
	execWatched,
	keyChanged,
	keyExists,
	keyGone,
	pairs,
	zsetScore,
} from "./redis.key-types.js";
import { readClient, resumeAt, scopedCursor, writeTo } from "./redis.keyspace.js";

const MAX_STRING_PREVIEW_BYTES = 256 * 1024;

const encode = (bytes: Buffer): EncodedRedisValueSchemaType => ({
	base64: bytes.toString("base64url"),
	utf8: redisBytesText(bytes),
});

const decode = (value: EncodedRedisValueSchemaType): Buffer =>
	Buffer.from(value.base64, "base64url");

const keyOf = (param: string): Buffer => Buffer.from(redisKeyFromParam(param), "base64url");

const encodePairs = (flat: Buffer[]) =>
	pairs(flat).map(([field, value]) => ({ field: encode(field), value: encode(value) }));

/** A SCAN-family reply's cursor: null when the scan is done. */
const scanNext = (cursor: Buffer | string): string | null =>
	String(cursor) === "0" ? null : String(cursor);

const escapeGlob = (value: string): string => value.replaceAll(/[\\*?[\]]/g, "\\$&");

const revisionOf = (dump: Buffer): string =>
	createHash("sha256").update(dump).digest("base64url");

/** 404 when the key is gone; 412 when it changed since the browser read `expected`, unless `force`. */
const assertRevision = async (client: Redis, key: Buffer, expected: string, force = false) => {
	const dump = await client.dumpBuffer(key);

	if (!dump) throw keyGone();

	if (!force && revisionOf(dump) !== expected) throw keyChanged();
};

const assertKeyType = (actual: string, expected: RedisKeyType): void => {
	if (actual === "none") throw keyGone();

	if (actual !== expected) {
		throw new HTTPException(400, {
			message: `This operation requires a ${expected} key, but the key is ${actual}.`,
		});
	}
};

/** What a key browser write left: the key's new revision, or that the write deleted it. */
const written = async (client: Redis, key: Buffer): Promise<KeyWriteResultSchemaType> => {
	const dump = await client.dumpBuffer(key);

	return {
		key: encode(key),
		revision: dump ? revisionOf(dump) : null,
		deleted: dump === null,
	};
};

/** Each key's type, TTL and memory; MEMORY USAGE is optional, so a refusal leaves it null. */
const summarize = async (client: Redis, keys: Buffer[]) => {
	const pipeline = client.pipeline();

	for (const key of keys) pipeline.type(key).pttl(key).call("MEMORY", "USAGE", key);

	const replies = (await pipeline.exec()) ?? [];

	return keys.map((key, i) => {
		const [[typeError, type], [ttlError, ttlMs], [, memory]] = replies.slice(i * 3, i * 3 + 3);
		const failed = typeError ?? ttlError;

		if (failed) throw failed;

		return {
			key: encode(key),
			type: redisKeyTypeSchema.catch("unknown").parse(type),
			ttlMs: Number(ttlMs),
			memoryBytes: memory == null ? null : Number(memory),
		};
	});
};

export const scanKeys = async (
	params: KeyScanQuerySchemaType,
): Promise<KeyScanResultSchemaType> => {
	const { db, limit, search, exactPattern, type, cursor } = params;
	const client = await readClient(db);
	const scope = { search, exactPattern, type };
	const at = cursor ? resumeAt(cursor, scope, z.string().regex(/^\d+$/)) : "0";
	const pattern = search ? (exactPattern ? search : `*${escapeGlob(search)}*`) : "*";

	const [nextRaw, keys] = type
		? await client.scanBuffer(at, "MATCH", pattern, "COUNT", limit, "TYPE", type)
		: await client.scanBuffer(at, "MATCH", pattern, "COUNT", limit);

	const next = scanNext(nextRaw);

	return {
		keys: await summarize(client, keys),
		nextCursor: next === null ? null : scopedCursor(scope, next),
		hasMore: next !== null,
	};
};

interface PageRequest {
	/** Where the previous page ended; null for the first page. */
	at: string | null;
	limit: number;
	full: boolean;
	direction: "forward" | "backward";
}

/** One page of a key's value: its length, the page, and where the next page starts. */
type Page = Pick<KeyDetailsResultSchemaType, "length" | "value"> & { next: string | null };

/** How the key browser pages each type's value. */
const PAGES: Record<
	RedisKeyTypeSchemaType,
	(client: Redis, key: Buffer, page: PageRequest) => Promise<Page>
> = {
	string: async (client, key, { full }) => {
		const readLimit = full ? KEY_STRING_FULL_BYTES : MAX_STRING_PREVIEW_BYTES;

		const [length, value] = await Promise.all([
			client.strlen(key),
			client.getrangeBuffer(key, 0, readLimit - 1),
		]);

		return {
			length,
			value: { kind: "string", value: encode(value), truncated: length > readLimit },
			next: null,
		};
	},
	hash: async (client, key, { at, limit }) => {
		const [length, [next, values]] = await Promise.all([
			client.hlen(key),
			client.hscanBuffer(key, at ?? "0", "COUNT", limit),
		]);

		return {
			length,
			value: { kind: "hash", entries: encodePairs(values) },
			next: scanNext(next),
		};
	},
	list: async (client, key, { at, limit }) => {
		const offset = Number(at ?? 0);

		const [length, values] = await Promise.all([
			client.llen(key),
			client.lrangeBuffer(key, offset, offset + limit - 1),
		]);

		const end = offset + values.length;

		return {
			length,
			value: {
				kind: "list",
				entries: values.map((value, i) => ({ index: offset + i, value: encode(value) })),
			},
			next: end < length ? String(end) : null,
		};
	},
	set: async (client, key, { at, limit }) => {
		const [length, [next, entries]] = await Promise.all([
			client.scard(key),
			client.sscanBuffer(key, at ?? "0", "COUNT", limit),
		]);

		return {
			length,
			value: { kind: "set", entries: entries.map(encode) },
			next: scanNext(next),
		};
	},
	zset: async (client, key, { at, limit }) => {
		const [length, [next, values]] = await Promise.all([
			client.zcard(key),
			client.zscanBuffer(key, at ?? "0", "COUNT", limit),
		]);

		return {
			length,
			value: {
				kind: "zset",
				entries: pairs(values).map(([member, score]) => ({
					member: encode(member),
					score: zsetScore(score.toString("utf8")),
				})),
			},
			next: scanNext(next),
		};
	},
	stream: async (client, key, { at, limit, direction }) => {
		const [length, fetched] = await Promise.all([
			client.xlen(key),
			direction === "forward"
				? client.xrangeBuffer(key, at ?? "-", "+", "COUNT", limit + 1)
				: client.xrevrangeBuffer(key, at ?? "+", "-", "COUNT", limit + 1),
		]);

		const entries = fetched.slice(0, limit).map(([id, fields]) => ({
			id: id.toString("utf8"),
			fields: encodePairs(fields),
		}));

		const lastId = entries.at(-1)?.id;

		return {
			length,
			value: { kind: "stream", entries },
			// An exclusive bound: the next page starts after the last entry of this one.
			next: fetched.length > limit && lastId ? `(${lastId}` : null,
		};
	},
	unknown: async () => ({ length: null, value: { kind: "unknown" }, next: null }),
};

export const getKeyDetails = async (
	params: KeyDetailsQuerySchemaType & { key: string },
): Promise<KeyDetailsResultSchemaType> => {
	const { db, cursor, limit, full, direction } = params;
	const key = keyOf(params.key);
	const client = await readClient(db);

	const [[summary], dump] = await Promise.all([
		summarize(client, [key]),
		client.dumpBuffer(key),
	]);

	if (!summary || !dump) throw keyGone();

	const scope = { key: params.key, type: summary.type, direction };
	const at = cursor ? resumeAt(cursor, scope, z.string().min(1).max(512)) : null;

	const { next, ...page } = await PAGES[summary.type](client, key, {
		at,
		limit,
		full,
		direction,
	});

	return {
		...summary,
		...page,
		revision: revisionOf(dump),
		nextCursor: next === null ? null : scopedCursor(scope, next),
		hasMore: next !== null,
	};
};

export const getStringChunk = async (
	params: KeyRawQuerySchemaType & { key: string },
): Promise<KeyRawResultSchemaType> => {
	const { db, offset, limit, expectedRevision } = params;
	const client = await readClient(db);
	const key = keyOf(params.key);
	assertKeyType(await client.type(key), "string");

	if (expectedRevision) await assertRevision(client, key, expectedRevision);

	const [length, chunk] = await Promise.all([
		client.strlen(key),
		client.getrangeBuffer(key, offset, offset + limit - 1),
	]);

	const next = offset + chunk.length;

	return {
		chunk: encode(chunk),
		length,
		nextOffset: next < length ? next : null,
		hasMore: next < length,
	};
};

export const createKey = (
	params: CreateKeySchemaType & DbParams,
): Promise<KeyWriteResultSchemaType> =>
	writeTo(params.db, async (client) => {
		const key = decode(params.key);
		await createValue(client, key, params.value, params.ttlMs);

		return written(client, key);
	});

/** The key type each action writes to; any type can be renamed or given a TTL. */
const ACTION_TYPES = {
	rename: null,
	setTtl: null,
	setString: "string",
	upsertHash: "hash",
	deleteHash: "hash",
	pushList: "list",
	setList: "list",
	deleteList: "list",
	addSet: "set",
	removeSet: "set",
	upsertZset: "zset",
	removeZset: "zset",
	appendStream: "stream",
	deleteStream: "stream",
} satisfies Record<KeyActionSchemaType["operation"]["action"], RedisKeyType | null>;

export const applyKeyAction = (
	params: KeyActionSchemaType & DbParams & { key: string },
): Promise<KeyWriteResultSchemaType> =>
	writeTo(params.db, async (client) => {
		const { operation } = params;
		const key = keyOf(params.key);
		const newKey = operation.action === "rename" ? decode(operation.newKey) : key;
		await client.watch(key, newKey);
		await assertRevision(client, key, params.expectedRevision, params.force);

		const required = ACTION_TYPES[operation.action];

		if (required) assertKeyType(await client.type(key), required);

		if (!newKey.equals(key) && (await client.exists(newKey))) throw keyExists();

		const tx = client.multi();

		switch (operation.action) {
			case "rename":
				if (!newKey.equals(key)) tx.rename(key, newKey);
				break;
			case "setTtl":
				if (operation.ttlMs === null) tx.persist(key);
				else tx.pexpire(key, operation.ttlMs);
				break;
			case "setString":
				tx.set(key, decode(operation.value), "KEEPTTL");
				break;
			case "upsertHash":
				tx.hset(key, decode(operation.field), decode(operation.value));
				break;
			case "deleteHash":
				tx.hdel(key, decode(operation.field));
				break;
			case "pushList":
				if (operation.side === "left") tx.lpush(key, decode(operation.value));
				else tx.rpush(key, decode(operation.value));
				break;
			case "setList":
				tx.lset(key, operation.index, decode(operation.value));
				break;
			case "deleteList": {
				// LREM removes by value, so the element is first replaced by a value no other holds.
				const marker = Buffer.concat([Buffer.from("db-studio:list-delete:"), randomBytes(32)]);

				tx.lset(key, operation.index, marker);
				tx.lrem(key, 1, marker);
				break;
			}

			case "addSet":
				tx.sadd(key, decode(operation.member));
				break;
			case "removeSet":
				tx.srem(key, decode(operation.member));
				break;
			case "upsertZset":
				tx.zadd(key, operation.score, decode(operation.member));
				break;
			case "removeZset":
				tx.zrem(key, decode(operation.member));
				break;
			case "appendStream":
				tx.xadd(
					key,
					operation.id,
					...operation.fields.flatMap(({ field, value }) => [decode(field), decode(value)]),
				);
				break;
			case "deleteStream":
				tx.xdel(key, operation.id);
				break;
		}

		await execWatched(tx);

		return written(client, newKey);
	});

export const deleteKey = (
	params: DeleteKeyQuerySchemaType & { key: string },
): Promise<DeleteKeyResultSchemaType> =>
	writeTo(params.db, async (client) => {
		const key = keyOf(params.key);
		await client.watch(key);
		await assertRevision(client, key, params.expectedRevision, params.force);
		await execWatched(client.multi().del(key));

		return { deleted: true };
	});
