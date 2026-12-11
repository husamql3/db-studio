import { z } from "zod";

/** The Redis types db-studio reads and writes. */
export const REDIS_KEY_TYPES = ["string", "hash", "list", "set", "zset", "stream"] as const;

export type RedisKeyType = (typeof REDIS_KEY_TYPES)[number];

/** A key's type as the key browser reports it: "unknown" is a type db-studio cannot read, such as a module's. */
export const redisKeyTypeSchema = z.enum([...REDIS_KEY_TYPES, "unknown"]);

export type RedisKeyTypeSchemaType = z.infer<typeof redisKeyTypeSchema>;

export const encodedRedisValueSchema = z.object({
	base64: z
		.string()
		.max(16 * 1024 * 1024)
		.refine(
			(value) => /^(?:[A-Za-z0-9_-]{4})*(?:[A-Za-z0-9_-]{2,3})?$/.test(value),
			"Invalid unpadded base64url value",
		),
	utf8: z.string().optional(),
});

export type EncodedRedisValueSchemaType = z.infer<typeof encodedRedisValueSchema>;

const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** The `utf8` of Redis bytes: their text when they are valid UTF-8, a leading BOM kept. */
export const redisBytesText = (bytes: Uint8Array): string | undefined => {
	try {
		return utf8.decode(bytes);
	} catch {
		return undefined;
	}
};

/** A key's URL segment: its base64url, or "-" for the empty key, which Redis allows. */
export const redisKeyParam = (base64: string): string => base64 || "-";

/** The base64url of the key a URL segment names. */
export const redisKeyFromParam = (param: string): string => (param === "-" ? "" : param);

/**
 * A command argument as the query runner reads it back: bare when it is one plain word, else
 * double-quoted with `"` and `\` escaped. The runner takes every other character inside quotes
 * as is, a control character or line break included.
 */
export const quoteRedisArg = (arg: string) =>
	/[\s"'\\]/.test(arg) || arg === "" ? `"${arg.replaceAll(/[\\"]/g, "\\$&")}"` : arg;

/** A page cursor the server issued; clients pass it back unchanged. */
const keyCursorSchema = z
	.string()
	.max(2048)
	.regex(/^[A-Za-z0-9_-]+$/);

/** The most bytes one `/keys/:key/raw` request reads. */
export const KEY_RAW_CHUNK_BYTES = 1024 * 1024;

/** The most bytes of a string a `full` key read returns. */
export const KEY_STRING_FULL_BYTES = 8 * 1024 * 1024;

/** The entries one key read returns unless it names a `limit`. */
export const KEY_DETAILS_PAGE_SIZE = 100;

export const keyScanQuerySchema = z.object({
	db: z.string(),
	cursor: keyCursorSchema.optional(),
	limit: z.coerce.number().int().min(1).max(200).default(50),
	search: z.string().max(512).optional(),
	/** Takes `search` as a Redis glob instead of a substring. */
	exactPattern: z.stringbool().default(false),
	type: z.enum(REDIS_KEY_TYPES).optional(),
});

export type KeyScanQuerySchemaType = z.infer<typeof keyScanQuerySchema>;

export const redisKeySummarySchema = z.object({
	key: encodedRedisValueSchema,
	type: redisKeyTypeSchema,
	ttlMs: z.number().int(),
	memoryBytes: z.number().int().nonnegative().nullable(),
});

export const keyScanResultSchema = z.object({
	keys: z.array(redisKeySummarySchema),
	nextCursor: z.string().nullable(),
	hasMore: z.boolean(),
});

export type KeyScanResultSchemaType = z.infer<typeof keyScanResultSchema>;

export const keyDetailsQuerySchema = z.object({
	db: z.string(),
	cursor: keyCursorSchema.optional(),
	limit: z.coerce.number().int().min(1).max(500).default(KEY_DETAILS_PAGE_SIZE),
	/** A string's whole value, up to KEY_STRING_FULL_BYTES, instead of its first 256 KiB. */
	full: z.stringbool().default(false),
	/** A stream's order: oldest entries first, or newest first. */
	direction: z.enum(["forward", "backward"]).default("forward"),
});

export type KeyDetailsQuerySchemaType = z.infer<typeof keyDetailsQuerySchema>;

/** A key in the URL, as `redisKeyParam` writes it. */
export const keyParamSchema = z.object({
	key: z
		.string()
		.min(1)
		.max(16 * 1024)
		.regex(/^[A-Za-z0-9_-]+$/),
});

const redisStringValueSchema = z.object({
	kind: z.literal("string"),
	value: encodedRedisValueSchema,
	truncated: z.boolean(),
});

const redisHashValueSchema = z.object({
	kind: z.literal("hash"),
	entries: z.array(
		z.object({ field: encodedRedisValueSchema, value: encodedRedisValueSchema }),
	),
});

const redisListValueSchema = z.object({
	kind: z.literal("list"),
	entries: z.array(z.object({ index: z.number().int(), value: encodedRedisValueSchema })),
});

const redisSetValueSchema = z.object({
	kind: z.literal("set"),
	entries: z.array(encodedRedisValueSchema),
});

const redisSortedSetValueSchema = z.object({
	kind: z.literal("zset"),
	entries: z.array(
		z.object({
			member: encodedRedisValueSchema,
			score: z.union([z.number(), z.literal("inf"), z.literal("-inf")]),
		}),
	),
});

const redisStreamValueSchema = z.object({
	kind: z.literal("stream"),
	entries: z.array(
		z.object({
			id: z.string(),
			fields: z.array(
				z.object({ field: encodedRedisValueSchema, value: encodedRedisValueSchema }),
			),
		}),
	),
});

const redisUnknownValueSchema = z.object({ kind: z.literal("unknown") });

export const redisKeyValueSchema = z.discriminatedUnion("kind", [
	redisStringValueSchema,
	redisHashValueSchema,
	redisListValueSchema,
	redisSetValueSchema,
	redisSortedSetValueSchema,
	redisStreamValueSchema,
	redisUnknownValueSchema,
]);

export const keyDetailsResultSchema = redisKeySummarySchema.extend({
	length: z.number().int().nonnegative().nullable(),
	revision: z.string(),
	value: redisKeyValueSchema,
	nextCursor: z.string().nullable(),
	hasMore: z.boolean(),
});

export type KeyDetailsResultSchemaType = z.infer<typeof keyDetailsResultSchema>;

export const keyRawQuerySchema = z.object({
	db: z.string(),
	offset: z.coerce.number().int().nonnegative().default(0),
	limit: z.coerce.number().int().min(1).max(KEY_RAW_CHUNK_BYTES).default(KEY_RAW_CHUNK_BYTES),
	expectedRevision: z.string().optional(),
});

export type KeyRawQuerySchemaType = z.infer<typeof keyRawQuerySchema>;

export const keyRawResultSchema = z.object({
	chunk: encodedRedisValueSchema,
	length: z.number().int().nonnegative(),
	nextOffset: z.number().int().nonnegative().nullable(),
	hasMore: z.boolean(),
});

export type KeyRawResultSchemaType = z.infer<typeof keyRawResultSchema>;

const createStringValueSchema = z.object({
	kind: z.literal("string"),
	value: encodedRedisValueSchema,
});

const createHashValueSchema = z.object({
	kind: z.literal("hash"),
	entries: z
		.array(z.object({ field: encodedRedisValueSchema, value: encodedRedisValueSchema }))
		.min(1),
});

const createListValueSchema = z.object({
	kind: z.literal("list"),
	entries: z.array(encodedRedisValueSchema).min(1),
});

const createSetValueSchema = z.object({
	kind: z.literal("set"),
	entries: z.array(encodedRedisValueSchema).min(1),
});

const createSortedSetValueSchema = z.object({
	kind: z.literal("zset"),
	entries: z.array(z.object({ member: encodedRedisValueSchema, score: z.number() })).min(1),
});

const createStreamValueSchema = z.object({
	kind: z.literal("stream"),
	id: z.string().default("*"),
	fields: z
		.array(z.object({ field: encodedRedisValueSchema, value: encodedRedisValueSchema }))
		.min(1),
});

export const createKeySchema = z
	.object({
		key: encodedRedisValueSchema,
		type: z.enum(REDIS_KEY_TYPES),
		value: z.discriminatedUnion("kind", [
			createStringValueSchema,
			createHashValueSchema,
			createListValueSchema,
			createSetValueSchema,
			createSortedSetValueSchema,
			createStreamValueSchema,
		]),
		ttlMs: z.number().int().positive().nullable().default(null),
	})
	.refine((key) => key.type === key.value.kind, {
		message: "The initial value does not match the selected Redis key type.",
		path: ["value", "kind"],
	});

export type CreateKeySchemaType = z.infer<typeof createKeySchema>;

export const keyWriteResultSchema = z.object({
	key: encodedRedisValueSchema,
	revision: z.string().nullable(),
	deleted: z.boolean(),
});

export type KeyWriteResultSchemaType = z.infer<typeof keyWriteResultSchema>;

const renameKeyActionSchema = z.object({
	action: z.literal("rename"),
	newKey: encodedRedisValueSchema,
});

const setTtlKeyActionSchema = z.object({
	action: z.literal("setTtl"),
	ttlMs: z.number().int().positive().nullable(),
});

const setStringKeyActionSchema = z.object({
	action: z.literal("setString"),
	value: encodedRedisValueSchema,
});

const upsertHashKeyActionSchema = z.object({
	action: z.literal("upsertHash"),
	field: encodedRedisValueSchema,
	value: encodedRedisValueSchema,
});

const deleteHashKeyActionSchema = z.object({
	action: z.literal("deleteHash"),
	field: encodedRedisValueSchema,
});

const pushListKeyActionSchema = z.object({
	action: z.literal("pushList"),
	side: z.enum(["left", "right"]),
	value: encodedRedisValueSchema,
});

const setListKeyActionSchema = z.object({
	action: z.literal("setList"),
	index: z.number().int(),
	value: encodedRedisValueSchema,
});

const deleteListKeyActionSchema = z.object({
	action: z.literal("deleteList"),
	index: z.number().int(),
});

const addSetKeyActionSchema = z.object({
	action: z.literal("addSet"),
	member: encodedRedisValueSchema,
});

const removeSetKeyActionSchema = z.object({
	action: z.literal("removeSet"),
	member: encodedRedisValueSchema,
});

const upsertSortedSetKeyActionSchema = z.object({
	action: z.literal("upsertZset"),
	member: encodedRedisValueSchema,
	score: z.number(),
});

const removeSortedSetKeyActionSchema = z.object({
	action: z.literal("removeZset"),
	member: encodedRedisValueSchema,
});

const appendStreamKeyActionSchema = z.object({
	action: z.literal("appendStream"),
	id: z.string().default("*"),
	fields: z
		.array(z.object({ field: encodedRedisValueSchema, value: encodedRedisValueSchema }))
		.min(1),
});

const deleteStreamKeyActionSchema = z.object({
	action: z.literal("deleteStream"),
	id: z.string(),
});

export const keyActionSchema = z.object({
	expectedRevision: z.string(),
	force: z.boolean().default(false),
	operation: z.discriminatedUnion("action", [
		renameKeyActionSchema,
		setTtlKeyActionSchema,
		setStringKeyActionSchema,
		upsertHashKeyActionSchema,
		deleteHashKeyActionSchema,
		pushListKeyActionSchema,
		setListKeyActionSchema,
		deleteListKeyActionSchema,
		addSetKeyActionSchema,
		removeSetKeyActionSchema,
		upsertSortedSetKeyActionSchema,
		removeSortedSetKeyActionSchema,
		appendStreamKeyActionSchema,
		deleteStreamKeyActionSchema,
	]),
});

export type KeyActionSchemaType = z.infer<typeof keyActionSchema>;

export const deleteKeyQuerySchema = z.object({
	db: z.string(),
	expectedRevision: z.string(),
	force: z.stringbool().default(false),
});

export type DeleteKeyQuerySchemaType = z.infer<typeof deleteKeyQuerySchema>;

export const deleteKeyResultSchema = z.object({ deleted: z.boolean() });

export type DeleteKeyResultSchemaType = z.infer<typeof deleteKeyResultSchema>;
