/**
 * node-postgres raises its connection failures as a bare `Error` with no code, so they are told
 * apart by their fixed message. Order matters: the connect timeout message also starts with
 * "Connection terminated".
 */
const CODELESS_FAILURES: Array<[RegExp, string]> = [
	[/^timeout exceeded when trying to connect$/, "POOL_ACQUIRE_TIMEOUT"],
	[/^(timeout expired|Connection terminated due to connection timeout)$/, "CONNECT_TIMEOUT"],
	[/^Connection terminated/, "CONNECTION_TERMINATED"],
	[/^Client has encountered a connection error/, "CONNECTION_BROKEN"],
];

/** A code for a node-postgres connection failure, which the driver raises without one. */
export const pgConnectionFailureCode = (message: string): string | undefined =>
	CODELESS_FAILURES.find(([pattern]) => pattern.test(message))?.[1];
