import {
	type CreateKeySchemaType,
	type EncodedRedisValueSchemaType,
	KEY_DETAILS_PAGE_SIZE,
	type KeyDetailsResultSchemaType,
	quoteRedisArg,
	type RedisKeyType,
} from "@db-studio/shared/types";

type InitialValue = {
	first: EncodedRedisValueSchemaType;
	second: EncodedRedisValueSchemaType;
	score: number;
};

type RedisKeyTypeInfo = {
	/** The key list's type badge. */
	badge: string;
	/** The read command "Open in runner" loads, given the quoted key. */
	readCommand: (key: string) => string;
	/** The create form's label for its first input. */
	firstLabel: string;
	/** The create form's second input: an encoded value, or a score. */
	second?: "value" | "score";
	initialValue: (input: InitialValue) => CreateKeySchemaType["value"];
};

export const REDIS_KEY_TYPE_INFO: Record<RedisKeyType, RedisKeyTypeInfo> = {
	string: {
		badge: "STR",
		readCommand: (key) => `GET ${key}`,
		firstLabel: "Initial value",
		initialValue: ({ first }) => ({ kind: "string", value: first }),
	},
	hash: {
		badge: "HASH",
		readCommand: (key) => `HGETALL ${key}`,
		firstLabel: "Initial field",
		second: "value",
		initialValue: ({ first, second }) => ({
			kind: "hash",
			entries: [{ field: first, value: second }],
		}),
	},
	list: {
		badge: "LIST",
		readCommand: (key) => `LRANGE ${key} 0 -1`,
		firstLabel: "Initial value",
		initialValue: ({ first }) => ({ kind: "list", entries: [first] }),
	},
	set: {
		badge: "SET",
		readCommand: (key) => `SMEMBERS ${key}`,
		firstLabel: "Initial value",
		initialValue: ({ first }) => ({ kind: "set", entries: [first] }),
	},
	zset: {
		badge: "ZSET",
		readCommand: (key) => `ZRANGE ${key} 0 -1 WITHSCORES`,
		firstLabel: "Initial member",
		second: "score",
		initialValue: ({ first, score }) => ({
			kind: "zset",
			entries: [{ member: first, score }],
		}),
	},
	stream: {
		badge: "XSTR",
		readCommand: (key) => `XRANGE ${key} - + COUNT ${KEY_DETAILS_PAGE_SIZE}`,
		firstLabel: "Initial field",
		second: "value",
		initialValue: ({ first, second }) => ({
			kind: "stream",
			id: "*",
			fields: [{ field: first, value: second }],
		}),
	},
};

/** The read command for a key, or null for a binary key or a type db-studio cannot read. */
export const redisReadCommand = ({ key, type }: KeyDetailsResultSchemaType): string | null =>
	key.utf8 === undefined || type === "unknown"
		? null
		: REDIS_KEY_TYPE_INFO[type].readCommand(quoteRedisArg(key.utf8));
