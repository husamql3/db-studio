import { randomBytes } from "node:crypto";
import { intro, log, outro, spinner } from "@clack/prompts";
import { slowConnectionHint } from "@db-studio/shared/constants";
import openUrl from "open";
import color from "picocolors";
import { createServer } from "@/app.js";
import { args } from "@/cmd/args.js";
import { getDatabaseConnectionDetails } from "@/cmd/connection-details.js";
import { loadEnv } from "@/cmd/load-env.js";
import { showStatus } from "@/cmd/show-status.js";
import { showVersion } from "@/cmd/show-version.js";
import { resolveConfig, startupDatabaseUrl } from "@/config.js";
import { connect, rememberStartupFailure } from "@/connection.js";
import { flushServerObservability, initServerObservability } from "@/observability.js";
import { closeAllConnections } from "@/open-connections.js";
import { SAMPLE_DATABASE_NAME, sampleDatabaseUrl } from "@/sample-database.js";
import { sanitizeErrorMessage } from "@/sanitize-error.js";

/** How many ports, from the default one, the CLI tries when neither `--port` nor `PORT` names one. */
const PORT_ATTEMPTS = 10;

type App = ReturnType<typeof createServer>["app"];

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
const listenOnFreePort = async (app: App, host: string, port: number, portChosen: boolean) => {
	for (let candidate = port; ; candidate++) {
		try {
			await listen(app, host, candidate);

			return candidate;
		} catch (error) {
			const inUse = error instanceof Error && "code" in error && error.code === "EADDRINUSE";

			if (!inUse) throw error;

			if (portChosen) {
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
	const flags = args();

	if (flags.version) {
		showVersion();
		process.exit(0);
	}

	if (flags.status) {
		await showStatus(flags);
		process.exit(0);
	}

	intro(color.inverse(" db-studio "));

	const dotenv = await loadEnv(flags.env);
	const config = resolveConfig(flags, process.env, dotenv.values);
	const databaseUrl = startupDatabaseUrl(flags, process.env, dotenv);

	// What the shell did not set, the env files add, as an export would: the database drivers
	// (PGSSLMODE, CLOUDFLARE_API_TOKEN) and the state directory read it there.
	for (const [key, value] of Object.entries(dotenv.values)) process.env[key] ??= value;

	let { password } = config;

	if (!password && config.passwordRequired) {
		password = randomBytes(18).toString("base64url");
		log.warn(
			`HOST=${config.host} exposes db-studio to the network, so it asks for a password (set DB_STUDIO_PASSWORD to choose one). Sign in with any username and the password ${color.cyan(password)}`,
		);
	}

	initServerObservability(config.telemetry);
	const { app } = createServer({ ...config, password });

	if (flags.sample) {
		await connect(await sampleDatabaseUrl(), { name: SAMPLE_DATABASE_NAME });
		log.success("Opened the sample database");
	} else if (databaseUrl) {
		log.success(`Using ${databaseUrl.source}`);
		const details = getDatabaseConnectionDetails(databaseUrl.url);
		const label = details ? `${details.name} at ${details.destination}` : "the database";
		const connectionSpinner = spinner();
		connectionSpinner.start(`Connecting to ${label}...`);
		const started = Date.now();

		const progress = setInterval(() => {
			const hint = slowConnectionHint(Math.floor((Date.now() - started) / 1000));

			if (hint) connectionSpinner.message(`Still connecting ${hint}`);
		}, 1000);

		try {
			await connect(databaseUrl.url);
			connectionSpinner.stop(`Connected to ${label}`);
		} catch (error) {
			connectionSpinner.stop(`Could not connect to ${label}`);

			// --database-url is an explicit request, so it fails. A stale URL left in .env or the
			// shell should not keep the server from opening on the Connect page instead.
			if (flags.databaseUrl) {
				// The process exits next; send the queued connect_failed event first.
				await flushServerObservability();
				throw error;
			}

			const message = sanitizeErrorMessage(
				error instanceof Error ? error.message : String(error),
			);

			// The Connect page shows it, with Retry for when the database is up.
			rememberStartupFailure(databaseUrl.url, databaseUrl.source, message);
			log.warn(`${message}\nChoose or fix a connection in the browser.`);
		} finally {
			clearInterval(progress);
		}
	} else if (flags.databaseUrl === false) {
		log.info("Starting without a database. Choose one in the browser.");
	} else {
		log.info(
			`No ${flags.varName} found. Choose a database in the browser, or run db-studio --sample to try a sample one.`,
		);
	}

	// Ctrl+C or SIGTERM: let open requests finish, then close the database connections, whose
	// idle timeout would otherwise keep the process alive. Registered before listen()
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
	const listening = await listenOnFreePort(app, config.host, config.port, config.portChosen);

	if (listening !== config.port) {
		log.warn(`Port ${config.port} is already in use, so db-studio uses ${listening}.`);
	}

	const serverUrl = config.serverUrl(listening);

	log.success(`Server listening at ${color.cyan(serverUrl)}`);

	if (flags.open) {
		try {
			await openUrl(serverUrl);
			log.success("Opened db-studio in your browser");
		} catch {
			log.warn(`Could not open your browser. Visit ${color.cyan(serverUrl)}`);
		}
	}

	outro(color.green("Ready"));
};
