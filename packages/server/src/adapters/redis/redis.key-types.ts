import {
	REDIS_KEY_TYPES,
	type ColumnInfoSchemaType,
	type DataTypes,
	type EncodedRedisValueSchemaType,
	type RedisKeyType,
	type StandardizedDataType,
} from "@db-studio/shared/types";
import type { ChainableCommander, Redis } from "ioredis";
import { z } from "zod";
import { HTTPException } from "@/http-exception.js";

/** `[a, b, c, d]` as `[[a, b], [c, d]]`: the field/value and member/score replies Redis flattens. */
export const pairs = <T>(flat: readonly T[]): Array<[T, T]> => {
	const out: Array<[T, T]> = [];

	for (let i = 0; i < flat.length; i += 2) out.push([flat[i] as T, flat[i + 1] as T]);

	return out;
};

/** A sorted-set score: JSON cannot carry the infinite ones as numbers. */
export type ZsetScore = number | "inf" | "-inf";

/** A score as Redis replies with it: decimal text, or `inf` / `-inf`. */
export const zsetScore = (text: string): ZsetScore =>
	text === "inf" || text === "-inf" ? text : Number(text);

/** A byte string to write: the grid's text, or the key browser's encoded bytes. */
type Leaf = string | EncodedRedisValueSchemaType;

/** A key's whole value, as a create writes it. */
export type WholeValue =
	| { kind: "string"; value: Leaf }
	| { kind: "hash"; entries: Array<{ field: Leaf; value: Leaf }> }
	| { kind: "list"; entries: Leaf[] }
	| { kind: "set"; entries: Leaf[] }
	| { kind: "zset"; entries: Array<{ member: Leaf; score: ZsetScore }> }
	| { kind: "stream"; id: string; fields: Array<{ field: Leaf; value: Leaf }> };

const bytes = (leaf: Leaf): string | Buffer =>
	typeof leaf === "string" ? leaf : Buffer.from(leaf.base64, "base64url");

/** Adds the commands that write `value` to `key` to `tx`. */
const writeValue = (tx: ChainableCommander, key: string | Buffer, value: WholeValue): void => {
	switch (value.kind) {
		case "string":
			tx.set(key, bytes(value.value));
			break;
		case "hash":
			tx.hset(
				key,
				...value.entries.flatMap(({ field, value }) => [bytes(field), bytes(value)]),
			);
			break;
		case "list":
			tx.rpush(key, ...value.entries.map(bytes));
			break;
		case "set":
			tx.sadd(key, ...value.entries.map(bytes));
			break;
		case "zset":
			tx.zadd(
				key,
				...value.entries.flatMap(({ member, score }) => [String(score), bytes(member)]),
			);
			break;
		case "stream":
			tx.xadd(
				key,
				value.id,
				...value.fields.flatMap(({ field, value }) => [bytes(field), bytes(value)]),
			);
			break;
	}
};

export const keyGone = () => new HTTPException(404, { message: "Redis key no longer exists" });

export const keyExists = () =>
	new HTTPException(409, { message: "A Redis key with this name already exists." });

export const keyChanged = () =>
	new HTTPException(409, { message: "This key changed since it was loaded." });

/** Runs a transaction: 409 when a WATCHed key changed first; a command Redis refused throws its reply. */
export const execWatched = async (tx: ChainableCommander): Promise<void> => {
	const results = await tx.exec();

	if (results === null) throw keyChanged();

	const failed = results.find(([error]) => error)?.[0];

	if (failed) throw failed;
};

/**
 * Creates `key` holding `value`, expiring after `ttlMs`, in one transaction: 409 when the key
 * exists. `client` must be a connection of its own (`writeTo`), since it WATCHes the key.
 */
export const createValue = async (
	client: Redis,
	key: string | Buffer,
	value: WholeValue,
	ttlMs: number | null,
): Promise<void> => {
	await client.watch(key);

	if (await client.exists(key)) {
		await client.unwatch();
		throw keyExists();
	}

	const tx = client.multi();
	writeValue(tx, key, value);

	if (ttlMs !== null) tx.pexpire(key, ttlMs);
	await execWatched(tx);
};

/** Replaces `key` with `newKey` holding `value`, in a transaction already WATCHing both. */
export const replaceValue = (
	tx: ChainableCommander,
	key: string,
	newKey: string,
	value: WholeValue,
): void => {
	tx.del(key);
	writeValue(tx, newKey, value);
};

const column = (
	columnName: string,
	dataType: DataTypes,
	dataTypeLabel: StandardizedDataType,
	{ isNullable = false, isPrimaryKey = false } = {},
): ColumnInfoSchemaType => ({
	columnName,
	dataType,
	dataTypeLabel,
	isNullable,
	columnDefault: null,
	isPrimaryKey,
	isForeignKey: false,
	referencedTable: null,
	referencedColumn: null,
	enumValues: null,
});

/** How the grid writes a cell Redis stores as text: text as is, nothing as "", the rest as JSON. */
const toText = (value: unknown): string =>
	typeof value === "string" ? value : value == null ? "" : JSON.stringify(value);

/** A grid value of a collection type, given as JSON or as its JSON text. */
const json = <T extends z.ZodType>(schema: T) =>
	z.preprocess((value) => {
		if (typeof value !== "string") return value;

		try {
			return JSON.parse(value);
		} catch {
			return value;
		}
	}, schema);

const fields = json(
	z.record(z.string(), z.unknown()).refine((value) => Object.keys(value).length > 0),
).transform((value) =>
	Object.entries(value).map(([field, v]) => ({ field, value: toText(v) })),
);

const elements = json(z.array(z.unknown()).min(1)).transform((value) => value.map(toText));

const score = z.union([
	z.enum(["inf", "-inf"]),
	z.literal("+inf").transform(() => "inf" as const),
	z.coerce.number(),
]);

/**
 * Each Redis type as the grid shows it: the type-table of its keys, its columns besides `key`
 * and `ttl`, how a row's columns are read, and the value a grid write takes, `shape`.
 */
export const KEY_TYPES = {
	string: {
		table: "strings",
		columns: [column("value", "text", "text", { isNullable: true })],
		commands: "GET / SET",
		read: async (client: Redis, key: string) => ({ value: await client.get(key) }),
		shape: "any text",
		value: z
			.unknown()
			.transform((value): WholeValue => ({ kind: "string", value: toText(value) })),
	},
	hash: {
		table: "hashes",
		columns: [column("value", "json", "json")],
		commands: "HGETALL / HSET",
		read: async (client: Redis, key: string) => ({ value: await client.hgetall(key) }),
		shape: 'a JSON object of at least one field, {"field": "value", ...}',
		value: fields.transform((entries): WholeValue => ({ kind: "hash", entries })),
	},
	list: {
		table: "lists",
		columns: [column("value", "array", "array")],
		commands: "LRANGE / RPUSH",
		read: async (client: Redis, key: string) => ({ value: await client.lrange(key, 0, -1) }),
		shape: "a JSON array of at least one element",
		value: elements.transform((entries): WholeValue => ({ kind: "list", entries })),
	},
	set: {
		table: "sets",
		columns: [column("value", "array", "array")],
		commands: "SMEMBERS / SADD",
		read: async (client: Redis, key: string) => ({ value: await client.smembers(key) }),
		shape: "a JSON array of at least one member",
		value: elements.transform((entries): WholeValue => ({ kind: "set", entries })),
	},
	zset: {
		table: "zsets",
		columns: [column("value", "json", "json")],
		commands: "ZRANGE WITHSCORES / ZADD",
		read: async (client: Redis, key: string) => ({
			value: pairs(await client.zrange(key, "0", "-1", "WITHSCORES")).map(
				([member, text]) => ({
					member,
					score: zsetScore(text),
				}),
			),
		}),
		shape: 'a JSON array of at least one {"member": "...", "score": number, "inf" or "-inf"}',
		value: json(z.array(z.object({ member: z.unknown(), score })).min(1)).transform(
			(entries): WholeValue => ({
				kind: "zset",
				entries: entries.map(({ member, score }) => ({ member: toText(member), score })),
			}),
		),
	},
	stream: {
		table: "streams",
		columns: [
			column("length", "number", "int"),
			column("first-id", "text", "text", { isNullable: true }),
			column("last-id", "text", "text", { isNullable: true }),
		],
		commands: "XLEN, XRANGE / XADD (streams are append-only: a write adds an entry)",
		read: async (client: Redis, key: string) => {
			const [length, [first], [last]] = await Promise.all([
				client.xlen(key),
				client.xrange(key, "-", "+", "COUNT", 1),
				client.xrevrange(key, "+", "-", "COUNT", 1),
			]);

			return { length, "first-id": first?.[0] ?? null, "last-id": last?.[0] ?? null };
		},
		shape: "a JSON object of the new entry's fields, at least one",
		value: fields.transform((fields): WholeValue => ({ kind: "stream", id: "*", fields })),
	},
} satisfies Record<
	RedisKeyType,
	{
		table: string;
		columns: ColumnInfoSchemaType[];
		commands: string;
		read: (client: Redis, key: string) => Promise<Record<string, unknown>>;
		shape: string;
		value: z.ZodType<WholeValue>;
	}
>;

export const REDIS_TABLES = REDIS_KEY_TYPES.map((type) => KEY_TYPES[type].table);

/** The key type whose type-table is `tableName`. */
export const tableType = (tableName: string): RedisKeyType | undefined =>
	REDIS_KEY_TYPES.find((type) => KEY_TYPES[type].table === tableName);

export const KEY_COLUMN = column("key", "text", "text", { isPrimaryKey: true });

export const TTL_COLUMN = column("ttl", "number", "int", { isNullable: true });

/** The value of a grid write of `type`; 400 when it has another shape. */
export const parseValue = (type: RedisKeyType, value: unknown): WholeValue => {
	const parsed = KEY_TYPES[type].value.safeParse(value);

	if (!parsed.success)
		throw new HTTPException(400, {
			message: `A ${type} value must be ${KEY_TYPES[type].shape}`,
		});

	return parsed.data;
};
