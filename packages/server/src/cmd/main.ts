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
import { connect } from "@/connection.js";
import { flushServerObservability, initServerObservability } from "@/observability.js";
import { closeAllConnections } from "@/open-connections.js";
import { sanitizeErrorMessage } from "@/sanitize-error.js";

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
	const config = resolveConfig(flags, process.env, dotenv.vars);
	const databaseUrl = startupDatabaseUrl(flags, process.env, dotenv.vars, dotenv.path);

	// What the shell did not set, the .env file adds, as an export would: the database drivers
	// (PGSSLMODE, CLOUDFLARE_API_TOKEN) and the state directory read it there.
	for (const [key, value] of Object.entries(dotenv.vars)) process.env[key] ??= value;

	let { password } = config;

	if (!password && config.passwordRequired) {
		password = randomBytes(18).toString("base64url");
		log.warn(
			`HOST=${config.host} exposes db-studio to the network, so it asks for a password (set DB_STUDIO_PASSWORD to choose one). Sign in with any username and the password ${color.cyan(password)}`,
		);
	}

	initServerObservability(config.telemetry);
	const { app } = createServer({ ...config, password });

	if (databaseUrl) {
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
			if (flags.databaseUrl) throw error;
			const message = error instanceof Error ? error.message : String(error);
			log.warn(`${sanitizeErrorMessage(message)}\nChoose or fix a connection in the browser.`);
		} finally {
			clearInterval(progress);
		}
	} else {
		const reason =
			flags.databaseUrl === false
				? "Starting without a database."
				: `No ${flags.varName} found.`;

		log.info(`${reason} Connect your own or choose “Try sample database” in the browser.`);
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
	app.listen({ hostname: config.host, port: config.port });

	log.success(`Server listening at ${color.cyan(config.serverUrl)}`);

	if (flags.open) {
		try {
			await openUrl(config.serverUrl);
			log.success("Opened db-studio in your browser");
		} catch {
			log.warn(`Could not open your browser. Visit ${color.cyan(config.serverUrl)}`);
		}
	}

	outro(color.green("Ready"));
};
