import { randomUUID } from "node:crypto";
import { chmod, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import {
	connectionColorSchema,
	type UpdateConnectionSchemaType,
} from "@db-studio/shared/types";
import { z } from "zod";
import { parseConnectionUrl } from "@/connection-url.js";
import { HTTPException } from "@/http-exception.js";

/**
 * Saved connections live in `~/.dbstudio/connections.json` (`DB_STUDIO_CONFIG_DIR` overrides the
 * directory). The file holds passwords, so it is written owner-only and its URLs never leave
 * the server: the browser gets `maskConnectionUrl` output and refers to entries by id.
 */
const savedConnectionSchema = z.object({
	id: z.string(),
	name: z.string(),
	url: z.string(),
	color: connectionColorSchema.nullable(),
	// Files written before read-only connections existed have no flag.
	readOnly: z.boolean().default(false),
	lastUsedAt: z.number(),
});

export type SavedConnection = z.infer<typeof savedConnectionSchema>;

const fileSchema = z.object({
	version: z.literal(1),
	connections: z.array(savedConnectionSchema),
});

export const configDir = () =>
	process.env.DB_STUDIO_CONFIG_DIR ?? join(homedir(), ".dbstudio");

const connectionsFile = () => join(configDir(), "connections.json");

/** The bundled sample database's file; `sample-database.ts` seeds it. */
export const sampleDatabaseFile = () => join(configDir(), "sample.sqlite");

export const isSampleDatabaseUrl = (url: string) =>
	sameConnection(url, `sqlite://${sampleDatabaseFile()}`);

const SECRET = "••••";

const SECRET_PARAMS = new Set(["authtoken", "password", "token"]);

/** A query parameter name as the driver reads it: `%61uthToken` is `authToken`. */
const decodeParamName = (name: string) => {
	try {
		return decodeURIComponent(name.replaceAll("+", " ")).toLowerCase();
	} catch {
		return name.toLowerCase();
	}
};

/** Replaces the password and any auth token or password query parameter with `••••`. */
export const maskConnectionUrl = (url: string): string =>
	url
		// The last `@` of the authority ends the password: drivers read `u:p@ss@host` as `p@ss`.
		.replace(/^([a-z][a-z0-9+.-]*:\/\/[^:/@?#]*:)[^/?#]*@/i, `$1${SECRET}@`)
		.replace(/([?&])([^=&#]*)=[^&#]*/g, (param, separator: string, name: string) =>
			SECRET_PARAMS.has(decodeParamName(name)) ? `${separator}${name}=${SECRET}` : param,
		);

/** `host/database` for a server, the file name for a file. */
export const defaultConnectionName = (url: string): string => {
	try {
		const { file, host, database } = parseConnectionUrl(url);

		if (file !== null) return basename(file) || url;

		return database ? `${host}/${database}` : host;
	} catch {
		return maskConnectionUrl(url);
	}
};

/** Two URLs name the same connection when they differ only in their secrets. */
export const sameConnection = (a: string, b: string) =>
	maskConnectionUrl(a) === maskConnectionUrl(b);

const readAll = async (): Promise<SavedConnection[]> => {
	let raw: string;

	try {
		raw = await readFile(connectionsFile(), "utf8");
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
		throw error;
	}

	const parsed = fileSchema.safeParse(JSON.parse(raw));

	if (!parsed.success) throw new Error(`${connectionsFile()} is not a valid connections file`);

	return parsed.data.connections;
};

const writeAll = async (connections: SavedConnection[]) => {
	const dir = configDir();
	await mkdir(dir, { recursive: true, mode: 0o700 });
	await chmod(dir, 0o700);
	// Write a sibling file and rename it over the old one, so a crash never leaves half a file.
	const temp = `${connectionsFile()}.${process.pid}.tmp`;
	await writeFile(temp, `${JSON.stringify({ version: 1, connections }, null, "\t")}\n`, {
		mode: 0o600,
	});
	await rename(temp, connectionsFile());
};

let queue: Promise<unknown> = Promise.resolve();

/** Runs read-modify-write cycles one at a time, so concurrent saves cannot drop each other. */
const mutate = <T>(change: (connections: SavedConnection[]) => [SavedConnection[], T]) => {
	const run = queue.then(async () => {
		const [next, result] = change(await readAll());
		await writeAll(next);

		return result;
	});

	queue = run.catch(() => {});

	return run;
};

const notFound = () => new HTTPException(404, { message: "Saved connection not found" });

export const listSavedConnections = (): Promise<SavedConnection[]> =>
	queue.then(readAll, readAll);

export const findSavedConnection = async (id: string): Promise<SavedConnection> => {
	const found = (await listSavedConnections()).find((c) => c.id === id);

	if (!found) throw notFound();

	return found;
};

/**
 * Saves a connection that just succeeded, or refreshes the entry it matches. A connection opened
 * read-only is saved read-only; an entry already read-only stays so. `name` names a new entry
 * only, so a rename survives the next open.
 */
export const recordConnection = (
	url: string,
	{ readOnly = false, name }: { readOnly?: boolean; name?: string } = {},
): Promise<SavedConnection> =>
	mutate((connections) => {
		const existing = connections.find((c) => sameConnection(c.url, url));

		const saved: SavedConnection = existing
			? { ...existing, url, readOnly: existing.readOnly || readOnly, lastUsedAt: Date.now() }
			: {
					id: randomUUID(),
					name: name ?? defaultConnectionName(url),
					url,
					color: null,
					readOnly,
					lastUsedAt: Date.now(),
				};

		return [
			existing
				? connections.map((c) => (c.id === saved.id ? saved : c))
				: [...connections, saved],
			saved,
		];
	});

export const updateSavedConnection = (
	id: string,
	{ name, color, readOnly }: UpdateConnectionSchemaType,
): Promise<SavedConnection> =>
	mutate((connections) => {
		const existing = connections.find((c) => c.id === id);

		if (!existing) throw notFound();

		const updated: SavedConnection = {
			...existing,
			name: name ?? existing.name,
			color: color === undefined ? existing.color : color,
			readOnly: readOnly ?? existing.readOnly,
		};

		return [connections.map((c) => (c.id === id ? updated : c)), updated];
	});

export const deleteSavedConnection = (id: string): Promise<void> =>
	mutate((connections) => {
		if (!connections.some((c) => c.id === id)) throw notFound();

		return [connections.filter((c) => c.id !== id), undefined];
	});
