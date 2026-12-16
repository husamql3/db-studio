import { z } from "zod";
import { type DatabaseTypeSchema, databaseTypeSchema } from "./database.types.js";

export const CONNECTION_COLORS = [
	"red",
	"orange",
	"amber",
	"green",
	"teal",
	"blue",
	"violet",
	"pink",
] as const;

export const connectionColorSchema = z.enum(CONNECTION_COLORS);

export type ConnectionColorSchemaType = z.infer<typeof connectionColorSchema>;

/** A saved connection as the browser sees it: never the URL itself, which holds the password. */
export const connectionSummarySchema = z.object({
	id: z.string(),
	name: z.string(),
	color: connectionColorSchema.nullable(),
	/** Opens in a read-only database session, so a stray write fails. */
	readOnly: z.boolean(),
	lastUsedAt: z.number(),
	dbType: databaseTypeSchema,
	/** The URL with its password and auth token replaced by `••••`. */
	maskedUrl: z.string(),
	/** The bundled sample database, which the app can reset to its seeded rows. */
	isSample: z.boolean(),
});

export type ConnectionSummarySchemaType = z.infer<typeof connectionSummarySchema>;

export const connectionsStateSchema = z.object({
	connections: z.array(connectionSummarySchema),
	/**
	 * The open connection this browser tab works with, or `null` before the first connection. `id`
	 * is `null` when the user deleted the saved entry of the connection that is still open.
	 * Each open connection has its own `connectionId`. A tab sends it as `X-Connection-Id`, the
	 * server answers from that connection, and it refuses one the server no longer has open.
	 */
	active: z
		.object({
			id: z.string().nullable(),
			dbType: databaseTypeSchema,
			connectionId: z.string(),
			/** The session refuses writes, so the app offers none. */
			readOnly: z.boolean(),
		})
		.nullable(),
	/**
	 * The database URL from the env files or the shell that did not open at startup, until it opens
	 * or is dismissed; `source` is where it came from, such as `DATABASE_URL in .env`.
	 */
	startupFailure: z
		.object({ source: z.string(), maskedUrl: z.string(), message: z.string() })
		.nullable(),
});

export type ConnectionsStateSchemaType = z.infer<typeof connectionsStateSchema>;

export const connectUrlSchema = z.object({
	url: z.string().trim().min(1, "Paste a connection URL"),
	/** Open in a read-only session and save the connection read-only. */
	readOnly: z.boolean().optional(),
});

export type ConnectUrlSchemaType = z.infer<typeof connectUrlSchema>;

export const updateConnectionSchema = z.object({
	name: z.string().trim().min(1, "Name is required").max(100).optional(),
	color: connectionColorSchema.nullable().optional(),
	readOnly: z.boolean().optional(),
});

export type UpdateConnectionSchemaType = z.infer<typeof updateConnectionSchema>;

/**
 * A database the server found on its own machine for the Connect page: never the URL itself.
 * A `url` was read from a `.env` file or names a database file, and opens by `id`; a `port` is a
 * server listening on its engine's default loopback port, which the Fields form fills in.
 */
export type DiscoveredConnectionSchemaType = {
	dbType: DatabaseTypeSchema;
	/** The URL scheme, which names the product (`sqlite` is SQLite, not libSQL or D1). */
	scheme: string;
} & (
	| {
			kind: "url";
			/** Stable for the same URL; `POST /connections/discover/:id/connect` opens it. */
			id: string;
			/** The variable (`POSTGRES_URL`) or the file's path from the working directory. */
			label: string;
			/** The `.env` file the variable is in, for a variable. */
			envFile?: string;
			/** The URL with its password and auth token replaced by `••••`. */
			maskedUrl: string;
	  }
	| { kind: "port"; port: number }
);
