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
 * Opening connections and switching their mode, one at a time: an open that read the old mode must
 * not register after the switch closed that mode's connections. A new URL is tested on its own
 * clients before it joins the open ones; the connections other browser tabs work with are never touched.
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

/** Tests `candidate` on its own clients, then opens it; resolves to the id the tab sends back. */
const open = async (candidate: OpenConnection): Promise<string> => {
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
export const connect = (
	rawUrl: string,
	{
		requireExistingFile = false,
		readOnly: requestedReadOnly = false,
		name,
	}: { requireExistingFile?: boolean; readOnly?: boolean; name?: string } = {},
): Promise<string> => {
	const url = normalizeConnectionUrl(rawUrl);

	return queued(async () => {
		// A pasted URL of a read-only saved connection opens read-only too.
		const readOnly =
			requestedReadOnly ||
			(await listSavedConnections()).some((c) => c.readOnly && sameConnection(c.url, url));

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

		const id = reuseOpen(url, readOnly) ?? (await open(candidate));
		await recordConnection(url, { readOnly, name }).catch((error) => {
			// The connection works; only remembering it failed.
			writeOperationalLog("warn", "connection_save_failed", errorFields(error));
		});

		return id;
	});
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

	if (!connectionId || !open) return { connections, active: null };

	return {
		connections,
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
