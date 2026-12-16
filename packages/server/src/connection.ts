import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import {
	type ConnectionSummarySchemaType,
	type ConnectionsStateSchemaType,
	type UpdateConnectionSchemaType,
} from "@db-studio/shared/types";
import { normalizeConnectionUrl, parseConnectionUrl, urlDbType } from "@/connection-url.js";
import {
	findSavedConnection,
	isSampleDatabaseUrl,
	listSavedConnections,
	maskConnectionUrl,
	recordConnection,
	type SavedConnection,
	sameConnection,
	updateSavedConnection,
} from "@/connections-store.js";
import { checkConnection } from "@/connectors/index.js";
import { HTTPException } from "@/http-exception.js";
import { captureServerEvent } from "@/observability.js";
import {
	assertCanOpenReadOnly,
	closeConnection,
	createConnection,
	getOpenConnection,
	listOpenConnections,
	type OpenConnection,
	registerConnection,
	requestConnectionId,
} from "@/open-connections.js";
import { errorFields, writeOperationalLog } from "@/operational-log.js";
import { sanitizeErrorMessage } from "@/sanitize-error.js";

/**
 * Registering connections and switching their mode, one at a time: an open that read the old mode
 * must not register after the switch closed that mode's connections. A new URL is tested on its
 * own clients first, outside the queue, so a URL that hangs until its timeout holds up no other
 * open; the connections other browser tabs work with are never touched.
 */
let opening: Promise<unknown> = Promise.resolve();

export const queued = <T>(run: () => Promise<T>): Promise<T> => {
	const result = opening.then(run);
	opening = result.catch(() => {});

	return result;
};

/**
 * What went wrong, never blank: Node's `AggregateError` for `localhost` (one refusal per
 * address) has an empty message, and `fetch failed` keeps its reason in `cause`.
 */
const reason = (error: unknown): string => {
	if (!(error instanceof Error)) return String(error);

	if (error instanceof AggregateError) {
		const inner = error.errors.map(reason).find(Boolean);

		if (inner) return inner;
	}

	if ((!error.message || error.message === "fetch failed") && error.cause !== undefined) {
		return reason(error.cause) || error.message || error.name;
	}

	return error.message || error.name;
};

/**
 * What to check next, by the driver's error code: its text alone rarely says. `connect_failed`
 * reports the codes that get no hint, so the common ones can be added here.
 */
const CONNECT_HINTS: Array<[codes: string[], hint: string]> = [
	[
		["ECONNREFUSED"],
		"Nothing is listening at that host and port: check that the database is running and the port is right.",
	],
	[["ENOTFOUND", "EAI_AGAIN"], "That host name does not resolve: check it for typos."],
	[
		["ETIMEDOUT", "ETIMEOUT", "CONNECT_TIMEOUT"],
		"The host did not answer: check the host, the port, and any firewall or VPN in between.",
	],
	[
		// PostgreSQL, MySQL, SQL Server, Oracle, Redis, MongoDB, ClickHouse
		["28P01", "ER_ACCESS_DENIED_ERROR", "ELOGIN", "ORA-01017", "WRONGPASS", "18", "516"],
		"Check the user name and password.",
	],
	[["3D000", "ER_BAD_DB_ERROR"], "Check the database name at the end of the URL."],
];

/**
 * The hint for `error`'s own code, else for an error it wraps: SQL Server's ESOCKET keeps the
 * refusal in `originalError`, then `cause`, then one `AggregateError` entry per address.
 */
const hintFor = (error: unknown): string | undefined => {
	if (!(error instanceof Error)) return undefined;

	const code = errorFields(error).error_code;

	// SQL Server raises every server error during login as ELOGIN; only this one is the credentials.
	const known =
		code === "ELOGIN" && !error.message.startsWith("Login failed for user") ? undefined : code;

	const originalError = "originalError" in error ? error.originalError : undefined;
	const inner = error instanceof AggregateError ? error.errors : [];

	return (
		(known && CONNECT_HINTS.find(([codes]) => codes.includes(known))?.[1]) ||
		[error.cause, originalError, ...inner].map(hintFor).find(Boolean)
	);
};

/** The reason a URL could not be opened, without the credentials or URL a driver echoes. */
export const connectFailureMessage = (error: unknown) => {
	const message = sanitizeErrorMessage(reason(error));
	const hint = hintFor(error);

	return hint ? `${message.replace(/\.$/, "")}. ${hint}` : message;
};

/** Already open: a second client on the same DuckDB file would fail to lock it. */
const reuseOpen = (url: string, readOnly: boolean) =>
	listOpenConnections().find(
		([, open]) => open.url === url && open.readOnly === readOnly,
	)?.[0];

/** Asked for read-only, or a pasted URL of a read-only saved connection. */
const opensReadOnly = async (url: string, requested: boolean) =>
	requested ||
	(await listSavedConnections()).some((c) => c.readOnly && sameConnection(c.url, url));

/** New clients for `url`, tested; on a failed test they are closed and it answers 400. */
const tested = async (
	url: string,
	readOnly: boolean,
	requireExistingFile: boolean,
): Promise<OpenConnection> => {
	let candidate: OpenConnection;

	try {
		candidate = createConnection(url, readOnly);
	} catch (error) {
		throw new HTTPException(400, { message: connectFailureMessage(error), cause: error });
	}

	const { file, inMemory } = candidate.parsed;

	if (requireExistingFile && file && !inMemory) {
		await access(file).catch(() => {
			throw new HTTPException(400, { message: `No database file at ${file}` });
		});
	}

	try {
		await checkConnection(candidate.connector);
	} catch (error) {
		await candidate.connector.close().catch(() => {});
		captureServerEvent({
			event: "connect_failed",
			properties: { db_type: candidate.parsed.dbType, ...errorFields(error) },
		});
		throw new HTTPException(400, {
			message: `Could not connect: ${connectFailureMessage(error)}`,
			cause: error,
		});
	}

	return candidate;
};

/** Opens a tested candidate under a new id. */
const register = (candidate: OpenConnection) => {
	const id = randomUUID();
	registerConnection(id, candidate);

	return id;
};

/**
 * Test `rawUrl`, open it and save it; resolves to its connection id. With `requireExistingFile`,
 * a SQLite or DuckDB path that does not exist is refused instead of created: a typo in the
 * browser should not leave an empty database file behind. With `readOnly`, it opens read-only
 * (400 for an engine that cannot) and is saved read-only. `name` names it when it is first saved.
 */
export const connect = async (
	rawUrl: string,
	options: { requireExistingFile?: boolean; readOnly?: boolean; name?: string } = {},
): Promise<string> => {
	const { requireExistingFile = false, readOnly: requested = false, name } = options;
	const url = normalizeConnectionUrl(rawUrl);
	const readOnly = await opensReadOnly(url, requested);

	const candidate = reuseOpen(url, readOnly)
		? undefined
		: await tested(url, readOnly, requireExistingFile);

	const id = await queued(async () => {
		// The saved mode changed while it was tested, and the switch closed that mode's connections.
		if ((await opensReadOnly(url, requested)) !== readOnly) {
			if (candidate) await candidate.connector.close().catch(() => {});

			return undefined;
		}

		const openId = reuseOpen(url, readOnly);

		// Another open of the same URL registered first.
		if (openId && candidate) await candidate.connector.close().catch(() => {});

		const id = openId ?? (candidate && register(candidate));

		if (!id) return undefined;

		await recordConnection(url, { readOnly, name }).catch((error) => {
			// The connection works; only remembering it failed.
			writeOperationalLog("warn", "connection_save_failed", errorFields(error));
		});

		return id;
	});

	// Its mode switched, or the open connection it would have reused closed: start over.
	return id ?? connect(rawUrl, options);
};

export const connectSaved = async (id: string) => {
	const saved = await findSavedConnection(id);

	return connect(saved.url, { requireExistingFile: true });
};

const toSummary = (saved: SavedConnection): ConnectionSummarySchemaType | null => {
	const dbType = urlDbType(saved.url);

	if (!dbType) return null;
	const { id, name, color, readOnly, lastUsedAt } = saved;

	return {
		id,
		name,
		color,
		readOnly,
		lastUsedAt,
		dbType,
		maskedUrl: maskConnectionUrl(saved.url),
		isSample: isSampleDatabaseUrl(saved.url),
	};
};

/**
 * The database URL from the env files or the shell that did not open at startup, kept until it
 * opens or the user dismisses it. The browser sees its source and masked URL, never the URL.
 */
let startupFailure: { url: string; source: string; message: string } | null = null;

/** `message` is the sanitized reason, which the browser shows. */
export const rememberStartupFailure = (url: string, source: string, message: string) => {
	startupFailure = { url, source, message };
};

export const forgetStartupFailure = () => {
	startupFailure = null;
};

/** Opens the startup URL that failed, as startup would have; a new failure replaces the message. */
export const retryStartupConnection = async (): Promise<string> => {
	const failed = startupFailure;

	if (!failed) throw new HTTPException(404, { message: "No startup connection to retry" });

	try {
		const id = await connect(failed.url);

		if (startupFailure === failed) startupFailure = null;

		return id;
	} catch (error) {
		if (startupFailure === failed) {
			startupFailure = { ...failed, message: connectFailureMessage(error) };
		}

		throw error;
	}
};

/** The saved connections and the open one `connectionId` names: by default, the requesting tab's. */
export const getConnectionsState = async (
	connectionId = requestConnectionId(),
): Promise<ConnectionsStateSchemaType> => {
	const saved = await listSavedConnections();

	const connections = saved
		.map(toSummary)
		.filter((summary) => summary !== null)
		.sort((a, b) => b.lastUsedAt - a.lastUsedAt);

	const open = connectionId && getOpenConnection(connectionId);

	const failed = startupFailure && {
		source: startupFailure.source,
		maskedUrl: maskConnectionUrl(startupFailure.url),
		message: startupFailure.message,
	};

	if (!connectionId || !open) return { connections, active: null, startupFailure: failed };

	return {
		connections,
		startupFailure: failed,
		active: {
			id: saved.find((c) => sameConnection(c.url, open.url))?.id ?? null,
			dbType: open.dbType,
			connectionId,
			readOnly: open.readOnly,
		},
	};
};

const summarize = (saved: SavedConnection) => {
	const summary = toSummary(saved);

	if (!summary)
		throw new HTTPException(500, { message: "Saved connection has an unknown engine" });

	return summary;
};

/**
 * Rename, recolor or switch read-only. A connection open in the old mode closes, in every tab: its
 * pools were opened read-write or read-only, so the tab reconnects to change mode.
 */
export const updateConnection = (id: string, change: UpdateConnectionSchemaType) =>
	queued(async () => {
		const found = await findSavedConnection(id);
		// Refuses a saved URL of an unknown engine before anything is changed.
		summarize(found);

		if (change.readOnly) assertCanOpenReadOnly(parseConnectionUrl(found.url));

		const updated = await updateSavedConnection(id, change);

		for (const [connectionId, open] of listOpenConnections()) {
			if (open.readOnly !== updated.readOnly && sameConnection(open.url, updated.url)) {
				await closeConnection(connectionId);
			}
		}

		return summarize(updated);
	});
