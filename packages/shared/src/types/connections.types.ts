import { z } from "zod";
import type { DatabaseTypeSchema } from "./database.types.js";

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
export type ConnectionSummarySchemaType = {
	id: string;
	name: string;
	color: ConnectionColorSchemaType | null;
	/** Opens in a read-only database session, so a stray write fails. */
	readOnly: boolean;
	lastUsedAt: number;
	dbType: DatabaseTypeSchema;
	/** The URL with its password and auth token replaced by `••••`. */
	maskedUrl: string;
};

export type ConnectionsStateSchemaType = {
	/** The saved connections, most recently used first. */
	connections: ConnectionSummarySchemaType[];
	/**
	 * The open connection this browser tab works with, or `null` before the first connection. `id`
	 * is `null` when the user deleted the saved entry of the connection that is still open.
	 * Each open connection has its own `connectionId`. A tab sends it as `X-Connection-Id`, the
	 * server answers from that connection, and it refuses one the server no longer has open.
	 */
	active: {
		id: string | null;
		dbType: DatabaseTypeSchema;
		connectionId: string;
		/** The session refuses writes, so the app offers none. */
		readOnly: boolean;
	} | null;
};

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
