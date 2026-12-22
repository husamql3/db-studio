import { DATABASE_TYPES } from "../types/database.types.js";

/**
 * The route prefixes mounted under `API_PREFIX`. Telemetry names each request after its prefix,
 * and the server's `app.ts` fails typecheck when it mounts a prefix missing from these lists.
 */
export const API_ROOT_RESOURCES = ["connections", "databases", "chat", "telemetry"] as const;

/** The route prefixes mounted under `API_PREFIX/:dbType`. */
export const API_DB_RESOURCES = [
	"tables",
	"records",
	"query",
	"keys",
	"routines",
	"logs",
] as const;

const API_RESOURCES = [...API_ROOT_RESOURCES, ...API_DB_RESOURCES];

/**
 * The engine and the resource an API path names, each undefined where it names none. `path` is
 * relative to `API_PREFIX`: `/:dbType/:resource/...`, or `/:resource/...` for a root resource
 * or a request whose base URL already holds the engine.
 */
export const apiPathParts = (path: string | undefined) => {
	const [first, second] = (path ?? "")
		.replace(/[?#].*$/, "")
		.split("/")
		.filter(Boolean);

	const dbType = DATABASE_TYPES.find((type) => type === first);
	const segment = dbType ? second : first;

	return { dbType, resource: API_RESOURCES.find((resource) => resource === segment) };
};

/**
 * The telemetry name of a request: its method and the resource its path names, or `other`, so
 * names stay a fixed set and never carry a table or query name.
 */
export const operationName = (method: string | undefined, path: string | undefined): string =>
	`${method?.toLowerCase() ?? "unknown"}_${apiPathParts(path).resource ?? "other"}`;
