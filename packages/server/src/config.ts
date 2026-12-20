import { existsSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULTS } from "@db-studio/shared/constants";
import { isLoopbackAddress, isLoopbackHostname } from "@/loopback.js";

type Env = Readonly<Record<string, string | undefined>>;

/** What the command line said; `false` is a `--no-…` flag. */
export type CliFlags = {
	env?: string | false;
	port?: string;
	host?: string;
	databaseUrl?: string | false;
	/** The environment variable that holds the database URL; DATABASE_URL by default. */
	varName: string;
};

/** The hosted AI proxy; `DB_STUDIO_PROXY_URL` points the chat at another one. */
const DEFAULT_PROXY_URL = "https://db-studio-proxy.husamql3.workers.dev";

/**
 * Where db-studio keeps its state (saved connections, the sample database, the telemetry
 * preference): `DB_STUDIO_CONFIG_DIR`, else `~/.dbstudio`. Read from the environment when used,
 * where the `.env` file's value has been added (see `main`).
 */
export const stateDir = (): string =>
	process.env.DB_STUDIO_CONFIG_DIR || path.join(homedir(), ".dbstudio");

const list = (value: string | undefined, normalize = (item: string) => item) =>
	value
		?.split(",")
		.map((item) => normalize(item.trim()))
		.filter(Boolean) ?? [];

/**
 * The AI proxy's origin. BYOK API keys are forwarded to it as request headers, so it must use
 * HTTPS unless it is the local `bun run dev` proxy on loopback.
 */
const proxyOrigin = (value: string): string => {
	let url: URL;

	try {
		url = new URL(value);
	} catch {
		throw new Error("DB_STUDIO_PROXY_URL is not a valid URL");
	}

	if (
		url.protocol !== "https:" &&
		!(url.protocol === "http:" && isLoopbackHostname(url.hostname))
	) {
		throw new Error("DB_STUDIO_PROXY_URL must use HTTPS unless it points at loopback");
	}

	return url.origin;
};

/**
 * The web build next to the bundle (`dist/web-dist`, staged with the npm package and the desktop
 * app), else the workspace's `packages/web/dist` when running from a checkout. Either may lack
 * `index.html`; the server then explains how to build it.
 */
const webDist = (): string => {
	const here = path.dirname(fileURLToPath(import.meta.url));
	const bundled = path.resolve(here, "web-dist");

	return existsSync(path.join(bundled, "index.html"))
		? bundled
		: path.resolve(here, "../../web/dist");
};

/**
 * The database URL to open at startup, and where it came from for the startup message. A flag
 * wins, then the shell, then the env files, so `DATABASE_URL=… npx db-studio` opens that
 * database even in a project whose `.env` names another. `dotenv.sources` names the file each
 * value came from.
 */
export const startupDatabaseUrl = (
	flags: Pick<CliFlags, "databaseUrl" | "varName" | "env">,
	env: Env,
	dotenv: { values: Env; sources: Env },
): { url: string; source: string } | null => {
	if (flags.databaseUrl === false) return null;

	if (flags.databaseUrl) return { url: flags.databaseUrl, source: "--database-url" };

	const name = flags.varName;

	if (env[name]) return { url: env[name], source: `${name} in the environment` };

	const url = dotenv.values[name];
	const file = flags.env || path.relative(process.cwd(), dotenv.sources[name] ?? ".env");

	if (url) return { url, source: `${name} in ${file}` };

	return null;
};

/** What `initServerObservability` reports with; the official project keys by default. */
export type TelemetryOptions = {
	/** `DB_STUDIO_TELEMETRY=0` turns telemetry off whatever the stored preference says. */
	enabled: boolean;
	sentryDsn?: string;
	posthogKey?: string;
	posthogHost?: string;
};

/**
 * Everything the server reads from its flags and environment, parsed once at startup. A flag
 * wins over the environment, which wins over the `.env` and `.env.local` files.
 */
export const resolveConfig = (
	flags: Pick<CliFlags, "host" | "port">,
	env: Env,
	dotenv: Env,
) => {
	const merged = { ...dotenv, ...env };
	const host = flags.host ?? merged.HOST ?? "127.0.0.1";
	const chosenPort = flags.port ?? merged.PORT;
	const port = Number.parseInt(chosenPort ?? String(DEFAULTS.PORT), 10);

	if (!Number.isInteger(port) || port < 0 || port > 65_535) {
		throw new Error(`Invalid port: ${chosenPort}`);
	}

	const telemetry: TelemetryOptions = {
		enabled: merged.DB_STUDIO_TELEMETRY !== "0",
		sentryDsn: merged.DB_STUDIO_SENTRY_DSN,
		posthogKey: merged.DB_STUDIO_POSTHOG_KEY,
		posthogHost: merged.DB_STUDIO_POSTHOG_HOST,
	};

	return {
		host,
		port,
		/** A flag or PORT named the port, so a taken one fails startup instead of moving on. */
		portChosen: chosenPort !== undefined,
		/**
		 * Every request needs it as the HTTP Basic password. Off loopback, anyone who reaches the
		 * port could use the API, so `main` generates one when none is set.
		 */
		password: merged.DB_STUDIO_PASSWORD || undefined,
		passwordRequired: !isLoopbackAddress(host),
		allowedHosts: list(merged.ALLOWED_HOSTS, (h) => h.toLowerCase()),
		allowedOrigins: list(merged.ALLOWED_ORIGINS),
		loopbackOrigins: merged.ALLOW_LOOPBACK_ORIGINS === "1",
		webDist: webDist(),
		proxyUrl: proxyOrigin(merged.DB_STUDIO_PROXY_URL ?? DEFAULT_PROXY_URL),
		telemetry,
		/** Where the CLI says it listens and opens the browser, given the port it listens on. */
		serverUrl: (listening: number) =>
			merged.DB_STUDIO_SERVER_URL ?? merged.PORTLESS_URL ?? `http://localhost:${listening}`,
	};
};
