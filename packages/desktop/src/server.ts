import { type ChildProcess, spawn } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { DEFAULTS } from "@db-studio/shared/constants";
import { app } from "electron";
import type { Logger } from "./log";

const READY_TIMEOUT_MS = 20_000;
const READY_POLL_MS = 250;
const TAIL_LINES = 10;

const freePort = () =>
	new Promise<number>((resolve, reject) => {
		const probe = createServer();
		probe.on("error", reject);
		probe.listen(0, "127.0.0.1", () => {
			const address = probe.address();
			probe.close(() =>
				typeof address === "object" && address
					? resolve(address.port)
					: reject(new Error("Could not allocate a port")),
			);
		});
	});

/**
 * Starts the server CLI without a database URL, so neither a URL exported in the user's shell nor
 * a .env file decides what the app opens; its /connect page takes it from there. Resolves once
 * the API answers. Rejects with the last output lines when the child exits or never answers.
 */
export const startServer = async (
	log: Logger,
): Promise<{ url: string; child: ChildProcess; output: string[] }> => {
	const dev = !app.isPackaged;

	const serverDir = dev
		? path.resolve(__dirname, "../../server")
		: path.join(process.resourcesPath, "server");

	const entry = path.join(serverDir, dev ? "dist/index.js" : "index.js");
	// Dev runs the workspace node_modules, built for the system Node ABI. Packaged runs Electron
	// as Node against the staged install.
	const command = dev ? "node" : process.execPath;
	const port = await freePort();
	const url = `http://127.0.0.1:${port}`;

	const args = [
		entry,
		"--port",
		String(port),
		"--host",
		"127.0.0.1",
		"--no-env",
		"--no-database-url",
	];

	const child = spawn(command, args, {
		stdio: ["ignore", "pipe", "pipe"],
		windowsHide: true,
		env: {
			...process.env,
			ELECTRON_RUN_AS_NODE: "1",
			// The log file wants plain text; picocolors (the CLI's colors) lets NO_COLOR win over
			// an inherited FORCE_COLOR.
			NO_COLOR: "1",
			// As packages/server's dev:app runs the server.
			...(dev && {
				DB_STUDIO_TELEMETRY: "0",
				DB_STUDIO_PROXY_URL:
					process.env.DB_STUDIO_PROXY_URL ?? "https://proxy.db-studio.localhost",
			}),
		},
	});

	// Registered at spawn so a quit during startup cannot orphan the child.
	app.once("before-quit", () => child.kill());
	log.info("server", `spawned pid ${child.pid} on port ${port}`);

	const output: string[] = [];

	const collect = (chunk: Buffer) => {
		for (const line of chunk.toString().split(/\r?\n/)) {
			if (!line.trim()) continue;
			log.info("server", line);
			output.push(line);

			if (output.length > TAIL_LINES) output.shift();
		}
	};

	child.stdout.on("data", collect);
	child.stderr.on("data", collect);

	const exited = new Promise<never>((_, reject) => {
		child.once("exit", (code) => reject(new Error(`The server exited with code ${code}.`)));
		child.once("error", reject);
	});

	try {
		const deadline = Date.now() + READY_TIMEOUT_MS;

		for (;;) {
			const ready = fetch(`${url}${DEFAULTS.API_PREFIX}/connections`, {
				signal: AbortSignal.timeout(2_000),
			}).then(
				(response) => response.ok,
				() => false,
			);

			if (await Promise.race([ready, exited])) return { url, child, output };

			if (Date.now() > deadline)
				throw new Error(`The server did not answer within ${READY_TIMEOUT_MS / 1000} s.`);
			await Promise.race([new Promise((r) => setTimeout(r, READY_POLL_MS)), exited]);
		}
	} catch (error) {
		child.kill();
		const reason = error instanceof Error ? error.message : String(error);
		throw new Error([reason, ...output].join("\n"));
	}
};
