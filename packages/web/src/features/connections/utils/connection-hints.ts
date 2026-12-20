import type { ConnectionSummarySchemaType } from "@db-studio/shared/types";

/**
 * A masked URL's location as path segments: `host:port`, then the database, or a file's folders
 * then its name. The scheme, user and password, query and fragment are dropped.
 */
const locationSegments = (maskedUrl: string): string[] =>
	maskedUrl
		.replace(/^[a-z][a-z0-9+.-]*:(\/\/)?/i, "")
		.replace(/^[^/@]*@/, "")
		.replace(/[?#].*$/, "")
		.split(/[\\/]/)
		.filter(Boolean);

/**
 * Where each saved connection that shares its name with another one points, keyed by id: the
 * shortest tail of its location that tells it apart, such as `…/app-a/dev.sqlite` beside
 * `…/app-b/dev.sqlite`, or `db-1:5432/shop` beside `db-2:5432/shop`. Connections with a unique
 * name get no hint.
 */
export const duplicateNameHints = (
	connections: ConnectionSummarySchemaType[],
): Map<string, string> => {
	const tail = (parts: string[], size: number) => parts.slice(-size).join("/");
	const hints = new Map<string, string>();

	for (const connection of connections) {
		const namesakes = connections.filter(
			(other) => other.id !== connection.id && other.name === connection.name,
		);

		if (namesakes.length === 0) continue;
		const segments = locationSegments(connection.maskedUrl);
		const others = namesakes.map((other) => locationSegments(other.maskedUrl));
		let size = Math.min(2, segments.length);

		while (
			size < segments.length &&
			others.some((other) => tail(other, size) === tail(segments, size))
		) {
			size++;
		}

		hints.set(connection.id, `${size < segments.length ? "…/" : ""}${tail(segments, size)}`);
	}

	return hints;
};

/** Opens a saved connection in a new browser tab, which keeps its own connection. */
export const openConnectionInNewTab = (id: string) => {
	window.open(`/connect?open=${encodeURIComponent(id)}`, "_blank", "noopener");
};
