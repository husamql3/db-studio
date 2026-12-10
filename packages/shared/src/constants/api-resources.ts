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

const API_RESOURCES: ReadonlySet<string> = new Set([
	...API_ROOT_RESOURCES,
	...API_DB_RESOURCES,
]);

const ENGINE_SEGMENTS: ReadonlySet<string> = new Set(DATABASE_TYPES);

/**
 * The telemetry name of a request: its method and the resource its path names, or `other`, so
 * names stay a fixed set and never carry a table or query name. `path` is relative to
 * `API_PREFIX`, with or without its `/:dbType` segment.
 */
export const operationName = (
	method: string | undefined,
	path: string | undefined,
): string => {
	const segments = (path ?? "")
		.replace(/[?#].*$/, "")
		.split("/")
		.filter(Boolean);

	const [first, second] = segments;
	const resource = first && ENGINE_SEGMENTS.has(first) ? second : first;

	return `${method?.toLowerCase() ?? "unknown"}_${resource && API_RESOURCES.has(resource) ? resource : "other"}`;
};
