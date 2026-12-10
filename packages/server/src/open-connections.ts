import { DATABASE_ENGINES, type DatabaseTypeSchema } from "@db-studio/shared/types";
import { type ConnectionUrl, parseConnectionUrl } from "@/connection-url.js";
import { CONNECTORS, type ConnectorFor } from "@/connectors/index.js";
import { HTTPException } from "@/http-exception.js";
import {
	currentConnectionId,
	currentRequestContext,
	errorFields,
	writeOperationalLog,
} from "@/operational-log.js";

export type OpenConnection = {
	[T in DatabaseTypeSchema]: {
		dbType: T;
		/** The URL as the user gave it, before an alias is rewritten for its driver. */
		url: string;
		parsed: ConnectionUrl;
		readOnly: boolean;
		connector: ConnectorFor<T>;
	};
}[DatabaseTypeSchema];

/** Answers 400 when the database `parsed` names cannot be opened read-only. */
export const assertCanOpenReadOnly = (parsed: ConnectionUrl): void => {
	const engine = DATABASE_ENGINES[parsed.dbType];

	if (!engine.readOnly) {
		throw new HTTPException(400, {
			message: `${engine.label} connections cannot be opened read-only`,
		});
	}

	// Closing its only instance would delete its data, and DuckDB cannot reopen memory read-only.
	if (parsed.inMemory) {
		throw new HTTPException(400, {
			message: "An in-memory database cannot be opened read-only",
		});
	}
};

/**
 * Throws when `url` is malformed or names an unsupported engine, or when `readOnly` is set for
 * a database that cannot be opened read-only; its clients connect on first use.
 */
export const createConnection = (url: string, readOnly = false): OpenConnection => {
	const parsed = parseConnectionUrl(url);

	if (readOnly) assertCanOpenReadOnly(parsed);

	// SAFETY: CONNECTORS maps each engine to its own connector, so the pair stays matched.
	return {
		dbType: parsed.dbType,
		url,
		parsed,
		readOnly,
		connector: CONNECTORS[parsed.dbType](parsed, readOnly),
	} as OpenConnection;
};

/**
 * The open connections by id. Each browser tab names its own in `X-Connection-Id`, so two tabs
 * work with two databases at once.
 * shortcut: a connection stays open until the server stops, add idle eviction if users open many.
 */
const connections = new Map<string, OpenConnection>();

/** Serves a request that names no connection: the CLI's `--database-url`, curl, scripts. */
let latestId: string | null = null;

/** Closed while this server runs: a tab naming one is told it is gone, not handed the latest. */
const closedIds = new Set<string>();

export const registerConnection = (id: string, connection: OpenConnection): void => {
	connections.set(id, connection);
	latestId = id;
};

/** Closes the clients of `connection`. Nothing waits on a failed close, so it is logged. */
export const closeClients = async ({ dbType, connector }: OpenConnection): Promise<void> => {
	try {
		await connector.close();
		writeOperationalLog("info", "db_pool_closed", { db_type: dbType });
	} catch (error) {
		writeOperationalLog("warn", "db_pool_close_failed", {
			db_type: dbType,
			...errorFields(error),
		});
	}
};

/** Close connection `id`; requests that name it get 409 from then on. */
export const closeConnection = async (id: string): Promise<void> => {
	const connection = connections.get(id);
	connections.delete(id);
	closedIds.add(id);

	if (latestId === id) latestId = null;

	if (connection) await closeClients(connection);
};

export const closeAllConnections = async (): Promise<void> => {
	await Promise.all([...connections.values()].map(closeClients));
};

export const getOpenConnection = (id: string) => connections.get(id);

export const listOpenConnections = () => [...connections];

/**
 * The connection a request arriving now reaches: the one it names, else the latest. Fixed on
 * arrival, so a connection another tab opens mid-request never takes this request over.
 */
export const arrivingConnectionId = (sent: string | null): string | undefined =>
	sent ?? latestId ?? undefined;

/** Inside a request, the connection fixed on its arrival; outside one (CLI startup, scripts), the latest. */
const scopedConnectionId = (): string | null | undefined =>
	currentRequestContext() ? currentConnectionId() : latestId;

/**
 * The connection the requesting tab shows on `/connections` and adopts: the one it names while it
 * is open; none when this server closed it; else (a new tab, or an id from before a restart) the
 * latest.
 */
export const requestConnectionId = (): string | null => {
	const sent = currentConnectionId();

	if (sent && closedIds.has(sent)) return null;

	return sent && connections.has(sent) ? sent : latestId;
};

/**
 * The connection this request reaches (see {@link arrivingConnectionId}). None when that
 * connection is gone: a request is never handed another tab's database.
 */
export const findRequestConnection = (): OpenConnection | undefined =>
	connections.get(scopedConnectionId() ?? "");

/** {@link findRequestConnection}, answering 409 when there is none. */
export const requestConnection = (): OpenConnection => {
	const connection = findRequestConnection();

	if (connection) return connection;

	throw new HTTPException(409, {
		message: currentConnectionId()
			? "The connection closed. Reload the page."
			: "No database is connected",
	});
};

/** The clients of this request's connection; adapters reach their database only through it. */
export const connector = <T extends DatabaseTypeSchema>(dbType: T): ConnectorFor<T> => {
	const connection = requestConnection();

	if (connection.dbType !== dbType) {
		throw new Error(`The connection is not a ${DATABASE_ENGINES[dbType].label} connection`);
	}

	// SAFETY: the check above proves the connection's engine is `T`.
	return connection.connector as ConnectorFor<T>;
};
