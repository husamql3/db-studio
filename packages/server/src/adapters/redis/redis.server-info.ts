import type {
	ConnectionInfoSchemaType,
	DatabaseInfoSchemaType,
	ServerLogEntrySchemaType,
	ServerLogsResult,
} from "@db-studio/shared/types";
import { logDetail, logsUnavailable, newestEntries } from "@/adapters/server-logs.js";
import { parseInfo } from "@/connectors/redis.js";
import { connector } from "@/open-connections.js";
import { readClient } from "./redis.keyspace.js";
import { quoteArg } from "./redis.runner.js";

/** One SLOWLOG GET reply: id, unix seconds, microseconds, argv, client address, client name. */
type SlowlogEntry = [number, number, number, string[], string?, string?];

/** One LATENCY LATEST reply: event, unix seconds, latest ms, max ms. */
type LatencyEntry = [string, number, number, number];

/**
 * A reply refusing a command: one the user may not run (NOPERM), or one the server lacks, has
 * disabled or renamed away, as managed services do with CONFIG and SLOWLOG.
 */
const isRefused = (e: unknown): e is Error =>
	e instanceof Error &&
	e.name === "ReplyError" &&
	/^NOPERM|unknown command|not allowed|unsupported/i.test(e.message);

/** For `.catch`: `fallback` when the server refused the command; any other failure escapes. */
const unlessRefused =
	<T>(fallback: T) =>
	(e: unknown): T => {
		if (isRefused(e)) return fallback;
		throw e;
	};

/** A CONFIG GET reply's value as a positive integer, else undefined. */
const configNumber = (reply: unknown): number | undefined => {
	const value = Array.isArray(reply) ? Number(reply[1]) : Number.NaN;

	return Number.isSafeInteger(value) && value > 0 ? value : undefined;
};

/** Every logical database the server has, or only the URL's when it will not say. */
export const databasesList = async (): Promise<DatabaseInfoSchemaType[]> => {
	const { defaultDb } = connector("redis");
	const client = await connector("redis").client(defaultDb);

	const [configured, keyspace] = await Promise.all([
		client.call("CONFIG", "GET", "databases").then(configNumber, unlessRefused(undefined)),
		client.info("keyspace").then(parseInfo, unlessRefused(parseInfo(""))),
	]);

	const indexes = configured ? Array.from({ length: configured }, (_, i) => i) : [defaultDb];

	return indexes.map((index) => ({
		name: String(index),
		size: `${Number(keyspace[`db${index}`]?.match(/^keys=(\d+)/)?.[1] ?? 0)} keys`,
		owner: "n/a",
		encoding: "n/a",
	}));
};

export const connectionInfo = async (): Promise<ConnectionInfoSchemaType> => {
	const client = await connector("redis").client();

	const [server, clients] = (
		await Promise.all([client.info("server"), client.info("clients")])
	).map(parseInfo);

	const maxClients =
		Number(clients?.maxclients) ||
		(await client
			.call("CONFIG", "GET", "maxclients")
			.then(configNumber, unlessRefused(undefined))) ||
		0;

	const { host, port, username, db } = client.options;

	return {
		host: host ?? null,
		port: port ?? null,
		user: username || "default",
		database: String(db ?? connector("redis").defaultDb),
		version: server?.redis_version ?? "unknown",
		active_connections: Number(clients?.connected_clients) || 0,
		max_connections: maxClients,
	};
};

/**
 * Redis serves no log over its protocol, so the slow log and the latency monitor's latest
 * spikes stand in for it.
 */
export const serverLogs = async (db: string): Promise<ServerLogsResult> => {
	const client = await readClient(db);

	try {
		// SAFETY: the reply shape SLOWLOG GET documents.
		const slowlog = (await client.call("SLOWLOG", "GET", "128")) as SlowlogEntry[];

		// The latency monitor is optional; a server that refuses it still has a slow log.
		// SAFETY: the reply shape LATENCY LATEST documents.
		const latency = (await client
			.call("LATENCY", "LATEST")
			.catch(unlessRefused([]))) as LatencyEntry[];

		const entries: ServerLogEntrySchemaType[] = [
			// SLOWLOG GET answers newest first.
			...slowlog.reverse().map(([id, seconds, micros, args, clientAddr, clientName]) => ({
				ts: new Date(Number(seconds) * 1000).toISOString(),
				level: "info" as const,
				rawLevel: "slowlog",
				message: args.map(quoteArg).join(" "),
				durationMs: Number(micros) / 1000,
				detail: logDetail({ id, client: clientAddr, client_name: clientName }),
			})),
			...latency.map(([event, seconds, latestMs, maxMs]) => ({
				ts: new Date(Number(seconds) * 1000).toISOString(),
				level: "warning" as const,
				rawLevel: "latency",
				source: event,
				message: `latency spike: ${event}`,
				durationMs: Number(latestMs),
				detail: logDetail({ max_ms: maxMs }),
			})),
		];

		return {
			available: true,
			source: "SLOWLOG GET + LATENCY LATEST",
			entries: newestEntries(entries),
		};
	} catch (e) {
		if (!isRefused(e)) throw e;

		return logsUnavailable(
			e.message.startsWith("NOPERM")
				? "Reading the slow log needs the +slowlog command, and +latency for latency spikes."
				: "This Redis server has SLOWLOG turned off.",
		);
	}
};
