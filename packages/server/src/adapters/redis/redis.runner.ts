import type { ExecuteQueryResult } from "@db-studio/shared/types";
import { infoEntries } from "@/connectors/redis.js";
import { HTTPException } from "@/http-exception.js";
import { pairs } from "./redis.key-types.js";
import { writeTo } from "./redis.keyspace.js";

type ShapeFn = (reply: unknown) => Pick<ExecuteQueryResult, "columns" | "rows" | "rowCount">;

const isStringArray = (v: unknown): v is string[] =>
	Array.isArray(v) && v.every((x) => typeof x === "string" || x === null);

/**
 * The field/value or member/score pairs of a reply, or null when it has none: RESP2 flattens
 * them (`[a, b, c, d]`), RESP3 nests them (`[[a, b], [c, d]]`).
 */
const replyPairs = (reply: unknown): Array<[unknown, unknown]> | null => {
	if (!Array.isArray(reply)) return null;

	if (
		reply.every((item): item is [unknown, unknown] => Array.isArray(item) && item.length === 2)
	) {
		return reply;
	}

	return reply.length % 2 === 0 ? pairs(reply) : null;
};

/**
 * The commands of redis-cli style input, each as its argv: one command per line, arguments
 * split on spaces and tabs, quoted with '…' or "…" (a backslash in double quotes takes the next
 * character as is). A line break inside quotes belongs to the argument.
 *
 *   'SET greeting "hello world"\nGET greeting' -> [["SET", "greeting", "hello world"], ["GET", "greeting"]]
 */
export function tokenizeCommands(input: string): string[][] {
	const commands: string[][] = [];
	let argv: string[] = [];
	let cur: string | null = null;
	let quote: "'" | '"' | null = null;

	const endArg = () => {
		if (cur !== null) argv.push(cur);
		cur = null;
	};

	for (let i = 0; i < input.length; i++) {
		const ch = input[i] ?? "";

		if (quote) {
			if (ch === quote) quote = null;
			else if (quote === '"' && ch === "\\" && i + 1 < input.length)
				cur = (cur ?? "") + (input[++i] ?? "");
			else cur = (cur ?? "") + ch;
		} else if (ch === "'" || ch === '"') {
			quote = ch;
			cur ??= "";
		} else if (ch === "\n") {
			endArg();

			if (argv.length > 0) commands.push(argv);
			argv = [];
		} else if (/\s/.test(ch)) {
			endArg();
		} else {
			cur = (cur ?? "") + ch;
		}
	}

	if (quote)
		throw new HTTPException(400, { message: "Unterminated quoted string in command" });

	endArg();

	if (argv.length > 0) commands.push(argv);

	return commands;
}

/** Quotes an argument the way `tokenizeCommands` reads it back. */
export const quoteArg = (arg: string) =>
	/[\s"'\\]/.test(arg) || arg === "" ? `"${arg.replaceAll(/[\\"]/g, "\\$&")}"` : arg;

const singleCellFallback: ShapeFn = (reply) => ({
	columns: ["result"],
	rows: [{ result: typeof reply === "string" ? reply : JSON.stringify(reply, null, 2) }],
	rowCount: 1,
});

const scalarShape: ShapeFn = (reply) => {
	if (reply === null) {
		return {
			columns: ["value"],
			rows: [{ value: null }],
			rowCount: 0,
		};
	}

	return {
		columns: ["value"],
		rows: [{ value: reply as string | number }],
		rowCount: 1,
	};
};

const statusShape: ShapeFn = (reply) => ({
	columns: ["status"],
	rows: [{ status: reply as string }],
	rowCount: 1,
});

const flatArrayShape: ShapeFn = (reply) => {
	if (!Array.isArray(reply)) return singleCellFallback(reply);

	return {
		columns: ["#", "value"],
		rows: reply.map((v, idx) => ({ "#": idx, value: v as unknown })),
		rowCount: reply.length,
	};
};

const pairArrayShape: ShapeFn = (reply) => {
	const entries = replyPairs(reply);

	if (!entries) return singleCellFallback(reply);
	const rows = entries.map(([field, value]) => ({ field, value }));

	return { columns: ["field", "value"], rows, rowCount: rows.length };
};

const zrangeWithScoresShape: ShapeFn = (reply) => {
	const entries = replyPairs(reply);

	if (!entries) return flatArrayShape(reply);
	const rows = entries.map(([member, score]) => ({ member, score }));

	return { columns: ["member", "score"], rows, rowCount: rows.length };
};

const infoShape: ShapeFn = (reply) => {
	if (typeof reply !== "string") return singleCellFallback(reply);
	const rows = infoEntries(reply);

	return { columns: ["section", "key", "value"], rows, rowCount: rows.length };
};

const xrangeShape: ShapeFn = (reply) => {
	if (!Array.isArray(reply)) return singleCellFallback(reply);

	const rows = reply.map((entry) => {
		if (!Array.isArray(entry) || entry.length < 2) return { id: null, fields: null };
		const [id, fields] = entry;

		return {
			id,
			fields: Object.fromEntries(
				(replyPairs(fields) ?? []).map(([field, value]) => [String(field), value]),
			),
		};
	});

	return { columns: ["id", "fields"], rows, rowCount: rows.length };
};

/** Keyed by uppercase command name; a command missing here replies as a single-cell JSON row. */
const COMMAND_SHAPES: Record<string, ShapeFn> = {
	PING: statusShape,
	GET: scalarShape,
	SET: statusShape,
	TYPE: scalarShape,
	TTL: scalarShape,
	EXISTS: scalarShape,
	DBSIZE: scalarShape,
	DEL: scalarShape,
	INCR: scalarShape,
	DECR: scalarShape,
	STRLEN: scalarShape,
	LLEN: scalarShape,
	SCARD: scalarShape,
	ZCARD: scalarShape,
	HLEN: scalarShape,

	HGET: scalarShape,
	HMGET: flatArrayShape,
	MGET: flatArrayShape,
	KEYS: flatArrayShape,
	LRANGE: flatArrayShape,
	SMEMBERS: flatArrayShape,

	HGETALL: pairArrayShape,
	HKEYS: flatArrayShape,
	HVALS: flatArrayShape,
	"CONFIG GET": pairArrayShape,

	// shapeReply answers ZRANGE … WITHSCORES with member/score rows before this table.
	ZRANGE: flatArrayShape,
	INFO: infoShape,
	XRANGE: xrangeShape,
	XREVRANGE: xrangeShape,
};

/** A reply as rows, by the command `argv` that got it, which may carry a `WITHSCORES`. */
function shapeReply(
	argv: string[],
	reply: unknown,
): Pick<ExecuteQueryResult, "columns" | "rows" | "rowCount"> {
	if (argv.length === 0) return singleCellFallback(reply);

	const cmd = argv[0].toUpperCase();
	const subcmd = argv[1]?.toUpperCase();

	if (
		(cmd === "ZRANGE" || cmd === "ZREVRANGE" || cmd === "ZRANGEBYSCORE") &&
		argv.some((a) => a.toUpperCase() === "WITHSCORES")
	) {
		return zrangeWithScoresShape(reply);
	}

	// Two-word commands like CONFIG GET
	if (subcmd) {
		const compound = `${cmd} ${subcmd}`;
		const shaper = COMMAND_SHAPES[compound];

		if (shaper) return shaper(reply);
	}

	const shaper = COMMAND_SHAPES[cmd];

	if (shaper) return shaper(reply);

	// Heuristic for unknown commands
	if (typeof reply === "string" || typeof reply === "number" || reply === null) {
		return scalarShape(reply);
	}

	if (isStringArray(reply)) return flatArrayShape(reply);

	return singleCellFallback(reply);
}

/**
 * Runs one command of the query runner. Its client is a connection of its own, so a command
 * that changes connection state, such as SELECT or SUBSCRIBE, ends with it.
 */
export const runCommand = async (db: string, query: string): Promise<ExecuteQueryResult> => {
	const commands = tokenizeCommands(query);
	const [argv] = commands;
	const [name, ...args] = argv ?? [];

	if (commands.length !== 1 || !name)
		throw new HTTPException(400, {
			message: `The runner runs one command at a time; this input holds ${commands.length}, one per line.`,
		});

	const startTime = performance.now();
	const reply = await writeTo(db, (client) => client.call(name, ...args));

	return {
		...shapeReply([name, ...args], reply),
		duration: performance.now() - startTime,
		message: typeof reply === "string" ? reply : undefined,
	};
};
