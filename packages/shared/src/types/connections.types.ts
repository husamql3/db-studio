import { z } from "zod";
import {
	DATABASE_ENGINES,
	pastedConnectionUrl,
	pastedUrlDbType,
	type ProtocolTraits,
} from "./database-engines.types.js";
import type { DatabaseTypeSchema } from "./database.types.js";

const TLS_REQUIRED =
	/no pg_hba\.conf entry .*?(?:no encryption|SSL off)|try using sslmode=require|insecure transport (?:is|are) prohibited|\b(?:SSL|TLS|encryption)(?: connection)? (?:is )?required\b|\brequires? (?:an? )?(?:SSL|TLS|encryption|encrypted connection)\b/i;

/** Only offer a change on an explicit plaintext refusal. The URL stays with the caller. */
export const tlsRetry = (rawUrl: string, message: string) => {
	if (!TLS_REQUIRED.test(message)) return;
	const dbType = pastedUrlDbType(rawUrl);

	if (!dbType) return;

	// Aliases (postgresql, mysql2, …) take the same option as the engine's Fields form.
	const protocols: ProtocolTraits[] = Object.values(DATABASE_ENGINES[dbType].protocols);
	const tls = protocols.map((p) => ("tls" in p ? p.tls : undefined)).find(Boolean);

	if (!tls) return;
	const url = pastedConnectionUrl(rawUrl);

	if (!URL.canParse(url)) return;
	const parsed = new URL(url);

	if ("scheme" in tls) {
		if (parsed.protocol === `${tls.scheme}:`) return;
		parsed.protocol = tls.scheme;

		return {
			url: parsed.href,
			hint: `Use the ${tls.scheme} scheme for SSL.`,
		};
	}

	const params = parsed.searchParams;
	const split = tls.param.indexOf("=");
	const key = tls.param.slice(0, split);
	const value = tls.param.slice(split + 1);
	const keys = new Set([key, ...(tls.aliases ?? [])]);

	for (const name of new Set(params.keys())) {
		if (!keys.has(name.toLowerCase())) continue;

		// Never replace an explicit verification mode, certificate or CA.
		if (
			params
				.getAll(name)
				.some((mode) => !/^(?:0|false|no|disabled?|prefer(?:red)?)$/i.test(mode))
		) {
			return;
		}

		if (name !== key) params.delete(name);
	}

	// MySQL's "require" encrypts without checking the server certificate.
	params.set(key, key === "sslmode" ? "verify-full" : value);

	return { url: parsed.href, hint: `Set ${key}=${params.get(key)} in the connection URL.` };
};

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
