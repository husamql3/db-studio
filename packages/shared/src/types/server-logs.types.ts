export const SERVER_LOG_LEVELS = ["fatal", "error", "warning", "info", "debug"] as const;

export type ServerLogLevel = (typeof SERVER_LOG_LEVELS)[number];

export type ServerLogEntrySchemaType = {
	/** ISO 8601 in UTC. */
	ts: string;
	level: ServerLogLevel;
	/** The engine's own severity label: LOG, Note, W, Information, 16… */
	rawLevel: string;
	/** Backend type, subsystem, component or logger name. */
	source?: string;
	/** SQLSTATE, error number, ORA- code… */
	code?: string;
	/** For a query line, the query itself. */
	message: string;
	durationMs?: number;
	/** The statement behind an error line. */
	statement?: string;
	/** Everything else the engine reported, keyed by its own field names. */
	detail: Record<string, string>;
};

/**
 * A server that keeps its log out of reach is an expected state, not a failure: the Logs tab
 * explains the reason instead of showing an error.
 */
export type ServerLogsResult =
	| {
			available: true;
			/** Where the entries were read from, e.g. "system.query_log". */
			source: string;
			/** Oldest first. */
			entries: ServerLogEntrySchemaType[];
	  }
	| { available: false; reason: string };
