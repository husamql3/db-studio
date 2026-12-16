import { createHash } from "node:crypto";
import { open, readdir, readFile } from "node:fs/promises";
import { connect as tcpConnect } from "node:net";
import { homedir } from "node:os";
import { join, parse, relative } from "node:path";
import {
	DATABASE_ENGINES,
	DATABASE_TYPES,
	type DatabaseTypeSchema,
	type DiscoveredConnectionSchemaType,
} from "@db-studio/shared/types";
import { parse as parseDotenv } from "dotenv";
import { normalizeConnectionUrl, parseConnectionUrl } from "@/connection-url.js";
import {
	listSavedConnections,
	maskConnectionUrl,
	sameConnection,
} from "@/connections-store.js";
import { HTTPException } from "@/http-exception.js";
import { isLoopbackAddress } from "@/loopback.js";

/** The local files read, in order: a value in `.env.local` overrides the same one in `.env`. */
const ENV_FILES = [".env.local", ".env"];

const DATABASE_FILE = /\.(sqlite3?|db3?|duckdb)$/i;

/** Folders whose files are dependencies or build output, not the project's own databases. */
const SKIPPED_DIRS = new Set(["node_modules", "dist", "build", "target", "vendor"]);

/** A port that answers nothing in this long is treated as closed, inside the ~200 ms budget. */
const PORT_TIMEOUT_MS = 150;

/**
 * The working directory, unless it is the filesystem root or the home directory: the desktop
 * app starts its server wherever the OS launched it (`/` from the Finder), which is no project.
 */
const projectDir = (cwd: string) =>
	cwd === parse(cwd).root || cwd === homedir() ? null : cwd;

const idOf = (url: string) => createHash("sha256").update(url).digest("hex").slice(0, 16);

/** The connection URLs in the project's `.env` files, each with its variable and file. */
const envUrls = async (dir: string) => {
	const found: { label: string; envFile: string; url: string }[] = [];

	for (const envFile of ENV_FILES) {
		const text = await readFile(join(dir, envFile), "utf-8").catch(() => "");

		for (const [label, value] of Object.entries(parseDotenv(text))) {
			try {
				const url = normalizeConnectionUrl(value.trim(), dir);
				parseConnectionUrl(url);
				found.push({ label, envFile, url });
			} catch {
				// Not a database URL: an API key, an http endpoint, a flag.
			}
		}
	}

	return found;
};

/** The engine a file's first bytes name, so a `.db` that is neither database is skipped. */
const fileEngine = async (path: string): Promise<DatabaseTypeSchema | null> => {
	const head = Buffer.alloc(16);
	const file = await open(path).catch(() => null);
	await file?.read(head, 0, 16, 0).catch(() => undefined);
	await file?.close();

	if (head.toString("latin1") === "SQLite format 3\0") return "sqlite";

	if (head.subarray(8, 12).toString("latin1") === "DUCK") return "duckdb";

	return null;
};

/** SQLite and DuckDB files in the project folder and its direct subfolders (`prisma/dev.db`). */
const databaseFiles = async (dir: string) => {
	const filesIn = async (folder: string) => {
		const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);

		return {
			files: entries
				.filter((e) => e.isFile() && DATABASE_FILE.test(e.name))
				.map((e) => join(folder, e.name)),
			folders: entries
				.filter((e) => e.isDirectory() && !e.name.startsWith(".") && !SKIPPED_DIRS.has(e.name))
				.map((e) => join(folder, e.name)),
		};
	};

	const top = await filesIn(dir);
	const nested = await Promise.all(top.folders.map(filesIn));
	const paths = [...top.files, ...nested.flatMap(({ files }) => files)];

	const found = await Promise.all(
		paths.map(async (path) => {
			const dbType = await fileEngine(path);

			return dbType && { label: relative(dir, path), url: `${dbType}://${path}` };
		}),
	);

	return found.filter((file) => file !== null);
};

/** Every URL found in the project folder, the first of each kept. */
const discoveredUrls = async (cwd = process.cwd()) => {
	const dir = projectDir(cwd);

	if (!dir) return [];
	const [env, files] = await Promise.all([envUrls(dir), databaseFiles(dir)]);
	const all = [...env, ...files];

	return all.filter(({ url }, i) => all.findIndex((other) => other.url === url) === i);
};

/** Each server engine's first scheme and its default port, as the Fields form fills them in. */
const SERVER_PORTS = DATABASE_TYPES.flatMap((dbType) => {
	const [scheme, traits] = Object.entries(DATABASE_ENGINES[dbType].protocols)[0];

	return "defaultPort" in traits ? [{ dbType, scheme, port: traits.defaultPort }] : [];
});

const isListening = (port: number) =>
	new Promise<boolean>((resolve) => {
		const socket = tcpConnect({ host: "127.0.0.1", port });

		const done = (open: boolean) => {
			socket.destroy();
			resolve(open);
		};

		socket.setTimeout(PORT_TIMEOUT_MS, () => done(false));
		socket.once("connect", () => done(true));
		socket.once("error", () => done(false));
	});

const loopbackPort = (url: string) => {
	try {
		const { host, port, file } = parseConnectionUrl(url);

		return file === null && isLoopbackAddress(host) ? port : null;
	} catch {
		return null;
	}
};

/**
 * What the Connect page offers besides typing a URL: connection URLs in the working directory's
 * `.env.local` and `.env`, SQLite and DuckDB files there, and servers on the default loopback
 * ports. Leaves out what is already saved, and a port a found or saved URL already points at.
 */
export const discoverConnections = async (): Promise<DiscoveredConnectionSchemaType[]> => {
	const [urls, saved, listening] = await Promise.all([
		discoveredUrls(),
		listSavedConnections(),
		Promise.all(SERVER_PORTS.map(({ port }) => isListening(port))),
	]);

	const known = [...urls.map(({ url }) => url), ...saved.map(({ url }) => url)];
	const knownPorts = new Set(known.map(loopbackPort));

	const found: DiscoveredConnectionSchemaType[] = urls
		.filter(({ url }) => !saved.some((s) => sameConnection(s.url, url)))
		.map(({ url, ...rest }) => {
			const { dbType, scheme } = parseConnectionUrl(url);

			return {
				kind: "url",
				id: idOf(url),
				dbType,
				scheme,
				maskedUrl: maskConnectionUrl(url),
				...rest,
			};
		});

	const ports = SERVER_PORTS.filter(
		({ port }, i) => listening[i] && !knownPorts.has(port),
	).map((server) => ({ kind: "port" as const, ...server }));

	return [...found, ...ports];
};

/** The URL of a found connection, looked up again so the browser only ever holds its id. */
export const discoveredUrl = async (id: string) => {
	const found = (await discoveredUrls()).find(({ url }) => idOf(url) === id);

	if (!found) throw new HTTPException(404, { message: "That connection is no longer there" });

	return found.url;
};
