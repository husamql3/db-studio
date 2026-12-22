/**
 * Starting the built CLI on a port another process already listens on. The CLI used to print
 * "Server listening" and "Ready", then exit with 0, because the listen error never reached it.
 *
 * Failure modes it covers:
 * - an explicit `--port` that is taken still reports "Ready" and exits 0, instead of exiting 1
 *   with a message that names the port;
 * - the default port (3333) taken exits instead of moving to the next free port;
 * - the fallback prints the default port's URL, not the one it listens on.
 *
 *   bunx tsx e2e/port-in-use.ts [build]
 *
 * Needs no database. Holds 127.0.0.1:3333 for the default-port scenario (a port someone else
 * already holds there serves as well). Writes e2e/artifacts/port-in-use-<build>.json.
 */
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { createServer, type Server } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { DEFAULTS } from "@db-studio/shared/constants";
import { checks, cliPath, freePort, writeArtifact } from "./lib.js";

const build = process.argv[2];
const SETTLE_MS = 15_000;
const { report, finish } = checks();

/** Listens on 127.0.0.1:port; resolves undefined when the port is already taken. */
const block = (port: number) =>
	new Promise<Server | undefined>((resolve, reject) => {
		const server = createServer();
		server.once("error", (error: NodeJS.ErrnoException) =>
			error.code === "EADDRINUSE" ? resolve(undefined) : reject(error),
		);
		server.listen({ host: "127.0.0.1", port }, () => resolve(server));
	});

/** Runs the CLI until it exits or prints Ready, whichever comes first. */
const run = async (args: string[]) => {
	// Unset what would name the port, the printed URL or a database for the CLI.
	const env = Object.fromEntries(
		Object.entries(process.env).filter(
			([key]) =>
				!["PORT", "DB_STUDIO_SERVER_URL", "PORTLESS_URL", "DATABASE_URL"].includes(key),
		),
	);

	// An empty folder, so the CLI finds no .env to read a database URL or port from.
	const dir = await mkdtemp(path.join(tmpdir(), "dbstudio-port-"));

	const child = spawn("node", [cliPath(build), ...args], {
		cwd: dir,
		env: {
			...env,
			HOST: "127.0.0.1",
			NO_COLOR: "1",
			DB_STUDIO_TELEMETRY: "0",
			DB_STUDIO_CONFIG_DIR: dir,
		},
		stdio: ["ignore", "pipe", "pipe"],
	});

	let output = "";
	child.stdout.on("data", (chunk) => (output += chunk));
	child.stderr.on("data", (chunk) => (output += chunk));
	const exited = new Promise<number | null>((resolve) => child.once("exit", resolve));

	const settled = await Promise.race([
		exited.then((code) => ({ exitCode: code })),
		new Promise<{ exitCode: "running" }>((resolve) => {
			const poll = setInterval(() => {
				if (!output.includes("Ready")) return;
				clearInterval(poll);
				// An exit right after Ready (the old behavior) wins over "running".
				setTimeout(() => resolve({ exitCode: "running" }), 500);
			}, 20);

			setTimeout(() => clearInterval(poll), SETTLE_MS);
		}),
		new Promise<{ exitCode: "timeout" }>((resolve) =>
			setTimeout(() => resolve({ exitCode: "timeout" }), SETTLE_MS),
		),
	]);

	return { ...settled, output, child, exited };
};

const lines = (output: string, replace: [string, string][]) =>
	output
		.split("\n")
		.map((line) => replace.reduce((text, [from, to]) => text.replaceAll(from, to), line))
		.map((line) => line.trimEnd())
		.filter(Boolean);

// An explicit --port that is taken: exit 1 and name the port.
const explicitPort = await freePort();
const explicitBlocker = await block(explicitPort);
const explicit = await run(["--port", String(explicitPort)]);

explicit.child.kill("SIGKILL");

explicitBlocker?.close();

report(
	"taken --port exits with 1",
	explicit.exitCode === 1 ? undefined : `exit ${explicit.exitCode}`,
);

report(
	"taken --port names the port and the next one",
	explicit.output.includes(
		`Port ${explicitPort} is already in use. Try --port ${explicitPort + 1}.`,
	)
		? undefined
		: explicit.output,
);

report(
	"taken --port never says Ready",
	explicit.output.includes("Ready") ? explicit.output : undefined,
);

// The default port taken: move to the next free port and listen there.
const defaultBlocker = await block(DEFAULTS.PORT);
const fallback = await run([]);
const fallbackUrl = fallback.output.match(/Server listening at (http:\/\/localhost:(\d+))/);
const fallbackPort = Number(fallbackUrl?.[2]);
const movedPort = Boolean(fallbackPort && fallbackPort !== DEFAULTS.PORT);

const answered =
	fallback.exitCode === "running" && fallbackPort
		? await fetch(`http://127.0.0.1:${fallbackPort}/api/connections`).then(
				(response) => response.status,
				(error: Error) => error.message,
			)
		: "not running";

fallback.child.kill("SIGTERM");

const fallbackExit = await Promise.race([
	fallback.exited,
	new Promise<string>((resolve) => setTimeout(() => resolve("still running"), 6_000)),
]);

fallback.child.kill("SIGKILL");

defaultBlocker?.close();

report(
	"taken default port keeps running",
	fallback.exitCode === "running" ? undefined : `exit ${fallback.exitCode}`,
);

report(
	"taken default port prints another port's URL",
	movedPort ? undefined : fallback.output,
);

report(
	"the printed URL answers",
	answered === 200 ? undefined : `GET /api/connections: ${answered}`,
);

report("SIGTERM still exits with 0", fallbackExit === 0 ? undefined : `exit ${fallbackExit}`);

const artifact = await writeArtifact(`port-in-use-${build ?? "dist"}.json`, {
	explicitPort: {
		exitCode: explicit.exitCode,
		output: lines(explicit.output, [
			[String(explicitPort + 1), "<port+1>"],
			[String(explicitPort), "<port>"],
		]),
	},
	defaultPort: {
		exitCode: fallback.exitCode,
		listensOnAnotherPort: movedPort,
		apiStatus: answered,
		sigtermExit: fallbackExit,
		output: lines(fallback.output, movedPort ? [[String(fallbackPort), "<fallback>"]] : []),
	},
});

finish(artifact);
