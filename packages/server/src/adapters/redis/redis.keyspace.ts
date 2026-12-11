import { REDIS_KEY_TYPES, type RedisKeyType } from "@db-studio/shared/types";
import type { Redis } from "ioredis";
import { z } from "zod";
import { EXACT_COUNT_LIMIT } from "@/adapters/base.adapter.js";
import { decodeCursor, encodeCursor, INVALID_CURSOR_MESSAGE } from "@/adapters/cursor.js";
import { HTTPException } from "@/http-exception.js";
import { connector } from "@/open-connections.js";

const COUNT_TTL_MS = 30_000;

/** Keys one SCAN call asks for. */
const SCAN_COUNT = 1000;

/** The logical database `db` names; "" is the one the URL names. */
const dbIndex = (db: string): number => {
	if (db === "") return connector("redis").defaultDb;
	const index = Number(db);

	if (!Number.isSafeInteger(index) || index < 0) {
		throw new HTTPException(400, {
			message: `Invalid Redis database index: "${db}". Expected a non-negative integer.`,
		});
	}

	return index;
};

/** The shared client of `db`, for reads. */
export const readClient = (db: string): Promise<Redis> =>
	connector("redis").client(dbIndex(db));

export interface TypeCounts {
	counts: Record<RedisKeyType, number>;
	/** True when the counts are estimated from a sample of the keyspace. */
	estimated: boolean;
}

/** Keyed by client: each open connection has its own clients, so tabs on two servers never share counts. */
const typeCountCache = new WeakMap<Redis, { at: number; counts: Promise<TypeCounts> }>();

/**
 * Every write goes through here: it runs on a connection of its own, since WATCH, MULTI and a
 * runner command such as SELECT hold connection state, and drops the type counts it may change.
 */
export const writeTo = async <T>(
	db: string,
	write: (client: Redis) => Promise<T>,
): Promise<T> => {
	const index = dbIndex(db);

	try {
		return await connector("redis").withIsolatedClient(index, write);
	} finally {
		typeCountCache.delete(await connector("redis").client(index));
	}
};

/** Every key of `type`, by a full SCAN, which can return a key twice. */
export const keysOfType = async (client: Redis, type: RedisKeyType): Promise<string[]> => {
	const keys = new Set<string>();
	let cursor = "0";

	do {
		const [next, batch] = await client.scan(cursor, "COUNT", SCAN_COUNT, "TYPE", type);

		for (const key of batch) keys.add(key);
		cursor = next;
	} while (cursor !== "0");

	return [...keys];
};

const perType = (count: (type: RedisKeyType) => number): Record<RedisKeyType, number> =>
	// SAFETY: the entries are one per REDIS_KEY_TYPES member.
	Object.fromEntries(REDIS_KEY_TYPES.map((type) => [type, count(type)])) as Record<
		RedisKeyType,
		number
	>;

/** The types of at least SCAN_COUNT keys, when the keyspace holds that many. */
const sampleTypes = async (client: Redis): Promise<string[]> => {
	const types: string[] = [];
	let cursor = "0";

	do {
		const [next, keys] = await client.scanBuffer(cursor, "COUNT", SCAN_COUNT);
		const pipeline = client.pipeline();

		for (const key of keys) pipeline.type(key);

		for (const [, type] of (await pipeline.exec()) ?? []) types.push(String(type));
		cursor = String(next);
	} while (cursor !== "0" && types.length < SCAN_COUNT);

	return types;
};

/**
 * Counting reads the whole keyspace, so like the SQL engines' row counts, a keyspace of
 * EXACT_COUNT_LIMIT keys or more is estimated: each type's share of a sample, scaled to DBSIZE.
 */
const countTypes = async (client: Redis): Promise<TypeCounts> => {
	const size = await client.dbsize();

	if (size < EXACT_COUNT_LIMIT) {
		const keys = new Map(
			await Promise.all(
				REDIS_KEY_TYPES.map(async (type) => [type, await keysOfType(client, type)] as const),
			),
		);

		return { counts: perType((type) => keys.get(type)?.length ?? 0), estimated: false };
	}

	const sample = await sampleTypes(client);

	return {
		counts: perType((type) =>
			Math.round((sample.filter((sampled) => sampled === type).length * size) / sample.length),
		),
		estimated: true,
	};
};

/** The keys of each type in `db`, kept 30s: a write drops them. */
export const typeCounts = async (db: string): Promise<TypeCounts> => {
	const client = await readClient(db);
	const cached = typeCountCache.get(client);

	if (cached && Date.now() - cached.at < COUNT_TTL_MS) return cached.counts;

	const entry = { at: Date.now(), counts: countTypes(client) };
	typeCountCache.set(client, entry);
	entry.counts.catch(() => {
		if (typeCountCache.get(client) === entry) typeCountCache.delete(client);
	});

	return entry.counts;
};

/** The request fields a cursor is only valid for. */
type CursorScope = Record<string, string | boolean | undefined>;

/** A cursor that resumes paging at `at`, for the request `scope` only. */
export const scopedCursor = (scope: CursorScope, at: unknown): string =>
	encodeCursor({ scope: JSON.stringify(scope), at });

/** Where `cursor` resumes; 400 when it is malformed or was issued for another `scope`. */
export const resumeAt = <T>(cursor: string, scope: CursorScope, at: z.ZodType<T>): T => {
	const decoded = decodeCursor(
		cursor,
		z.object({ scope: z.literal(JSON.stringify(scope)), at }),
	);

	if (!decoded) throw new HTTPException(400, { message: INVALID_CURSOR_MESSAGE });

	return decoded.at;
};
