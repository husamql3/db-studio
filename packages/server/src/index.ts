import { relative } from "node:path";
import { intro, log, outro, spinner } from "@clack/prompts";
import { DEFAULTS } from "@db-studio/shared/constants";
import openUrl from "open";
import color from "picocolors";
import { args } from "@/cmd/args.js";
import { getDatabaseUrl } from "@/cmd/get-db-url.js";
import { loadEnv } from "@/cmd/load-env.js";
import { showStatus } from "@/cmd/show-status.js";
import { showVersion } from "@/cmd/show-version.js";
import { isLoopbackAddress } from "@/loopback.js";
import { sanitizeErrorMessage } from "@/sanitize-error.js";

/** How many ports, from the default one, the CLI tries when neither `--port` nor `PORT` names one. */
const PORT_ATTEMPTS = 10;

type App = ReturnType<typeof import("@/app.js").createServer>["app"];

/**
 * Resolves once the server listens on the port, and rejects with the listen error. `app.listen`
 * returns before the port is bound and srvx, under @elysiajs/node, drops the error, so this
 * waits on the srvx server's `ready()`.
 */
const listen = (app: App, hostname: string, port: number) =>
	new Promise<void>((resolve, reject) => {
		app.listen({ hostname, port }, (server) => {
			// SAFETY: @elysiajs/node types its server as Bun's; its `raw` is the srvx server it started.
			// oxlint-disable-next-line anti-slop/no-chained-type-assertions -- the types name no `raw`
			const { raw } = server as unknown as { raw: { ready: () => Promise<object> } };
			raw.ready().then(() => resolve(), reject);
		});
	});

/**
 * Listens on `port`. When that port is taken and no flag or variable chose it, tries the next
 * ones; a chosen port that is taken fails startup. Returns the port it listens on.
 */
const listenOnFreePort = async (app: App, host: string, port: number, portGiven: boolean) => {
	for (let candidate = port; ; candidate++) {
		try {
			await listen(app, host, candidate);

			return candidate;
		} catch (error) {
			const inUse = error instanceof Error && "code" in error && error.code === "EADDRINUSE";

			if (!inUse) throw error;

			if (portGiven) {
				throw new Error(`Port ${candidate} is already in use. Try --port ${candidate + 1}.`);
			}

			if (candidate - port + 1 >= PORT_ATTEMPTS) {
				throw new Error(
					`Ports ${port} to ${candidate} are already in use. Choose another with --port.`,
				);
			}
		}
	}
};

export const main = async () => {
	const { env, port, databaseUrl, varName, open, sample, status, version } = args();

	if (version) {
		showVersion();
		process.exit(0);
	}

	if (status) {
		await showStatus(env, databaseUrl, varName);
		process.exit(0);
	}

	intro(color.inverse(" db-studio "));

	const ENV = await loadEnv(env);

	// Populate other env variables from .env and .env.local if not already set in process.env
	if (ENV) {
		for (const [key, value] of Object.entries(ENV.values)) {
			if (process.env[key] === undefined) {
				process.env[key] = value;
			}
		}
	}

	const portSetting = port ?? process.env.PORT;
	const PORT = Number.parseInt(portSetting ?? String(DEFAULTS.PORT), 10);
	// Loopback only by default: the server holds saved database passwords. HOST opts in to more.
	const HOST = process.env.HOST ?? "127.0.0.1";

	// Off loopback, anyone who reaches the port could use the API, so require a password.
	if (!isLoopbackAddress(HOST) && !process.env.DB_STUDIO_PASSWORD) {
		const { randomBytes } = await import("node:crypto");
		process.env.DB_STUDIO_PASSWORD = randomBytes(18).toString("base64url");
		log.warn(
			`HOST=${HOST} exposes db-studio to the network, so it asks for a password (set DB_STUDIO_PASSWORD to choose one). Sign in with any username and the password ${color.cyan(process.env.DB_STUDIO_PASSWORD)}`,
		);
	}

	const VAR_NAME = varName || DEFAULTS.VAR_NAME;
	const DATABASE_URL = databaseUrl || getDatabaseUrl(ENV?.values, VAR_NAME);

	const { flushServerObservability, initServerObservability } =
		await import("@/observability.js");

	initServerObservability();

	if (sample) {
		// Imported after the .env file is loaded, like the database layer below.
		const { connect } = await import("@/connection.js");
		const { SAMPLE_DATABASE_NAME, sampleDatabaseUrl } = await import("@/sample-database.js");
		await connect(await sampleDatabaseUrl(), { name: SAMPLE_DATABASE_NAME });
		log.success("Opened the sample database");
	} else if (DATABASE_URL) {
		const source =
			ENV && ENV.values[VAR_NAME] === DATABASE_URL
				? `${VAR_NAME} in ${env ?? relative(process.cwd(), ENV.sources[VAR_NAME])}`
				: `${VAR_NAME} in environment`;

		log.success(databaseUrl ? "Using database URL from --database-url" : `Found ${source}`);
		// Imported after the .env file is loaded: the database layer reads driver settings from it.
		const { getDatabaseConnectionDetails } = await import("@/cmd/connection-details.js");
		const { connect, rememberStartupFailure } = await import("@/connection.js");
		const details = getDatabaseConnectionDetails(DATABASE_URL);
		const label = details ? `${details.name} at ${details.destination}` : "the database";
		const connectionSpinner = spinner();
		connectionSpinner.start(`Connecting to ${label}...`);

		try {
			await connect(DATABASE_URL);
			connectionSpinner.stop(`Connected to ${label}`);
		} catch (error) {
			connectionSpinner.stop(`Could not connect to ${label}`);

			// --database-url is an explicit request, so it fails. A stale URL left in .env or the
			// shell should not keep the server from opening on the Connect page instead.
			if (databaseUrl) {
				// The process exits next; send the queued connect_failed event first.
				await flushServerObservability();
				throw error;
			}

			const message = sanitizeErrorMessage(
				error instanceof Error ? error.message : String(error),
			);

			// The Connect page shows it, with Retry for when the database is up.
			rememberStartupFailure(DATABASE_URL, source, message);
			log.warn(`${message}\nChoose or fix a connection in the browser.`);
		}
	} else {
		log.info(
			`No ${VAR_NAME} found. Choose a database in the browser, or run db-studio --sample to try a sample one.`,
		);
	}

	const { createServer } = await import("@/app.js");
	const { closeAllConnections } = await import("@/open-connections.js");
	const { app } = createServer();

	// Ctrl+C or SIGTERM: let open requests finish, then close the database connections, whose
	// idle timeout would otherwise keep the process alive for 30 s. Registered before listen()
	// so it runs before srvx's own handler, which would stop the server without waiting.
	const stop = async () => {
		const deadline = new Promise((resolve) => setTimeout(resolve, 5_000));
		await Promise.race([app.server?.stop(), deadline]);
		await Promise.race([
			Promise.allSettled([closeAllConnections(), flushServerObservability()]),
			deadline,
		]);
		process.exit(0);
	};

	process.once("SIGINT", stop);
	process.once("SIGTERM", stop);
	const listening = await listenOnFreePort(app, HOST, PORT, portSetting !== undefined);

	if (listening !== PORT) {
		log.warn(`Port ${PORT} is already in use, so db-studio uses ${listening}.`);
	}

	const serverUrl =
		process.env.DB_STUDIO_SERVER_URL ??
		process.env.PORTLESS_URL ??
		`http://localhost:${listening}`;

	log.success(`Server listening at ${color.cyan(serverUrl)}`);

	if (open) {
		try {
			await openUrl(serverUrl);
			log.success("Opened db-studio in your browser");
		} catch {
			log.warn(`Could not open your browser. Visit ${color.cyan(serverUrl)}`);
		}
	}

	outro(color.green("Ready"));
};

if (process.env.NODE_ENV !== "test") {
	main().catch((error: unknown) => {
		const message = error instanceof Error ? error.message : String(error);
		outro(color.red(`Startup failed: ${sanitizeErrorMessage(message)}`));
		process.exit(1);
	});
}
