import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { log, outro } from "@clack/prompts";
import { DEFAULTS } from "@db-studio/shared/constants";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ServerOptions } from "@/app.js";
import { main } from "@/cmd/main.js";

// The real CLI runs against a real .env file; only the terminal output and the HTTP server are
// replaced, so the test sees what the server is built with and where it would listen.
const { listen, createServer, cli } = vi.hoisted(() => ({
	listen: vi.fn(),
	createServer: vi.fn((_options: ServerOptions) => ({ app: { listen } })),
	cli: { program: undefined as unknown },
}));

// commander keeps parsed options on its module-level program, so each run gets a fresh one.
vi.mock("commander", async (importOriginal) => {
	const commander = await importOriginal<typeof import("commander")>();

	return {
		...commander,
		get program() {
			return cli.program;
		},
	};
});

vi.mock("@clack/prompts", () => ({
	intro: vi.fn(),
	outro: vi.fn(),
	log: { success: vi.fn(), warn: vi.fn(), info: vi.fn() },
	spinner: () => ({ start: vi.fn(), stop: vi.fn() }),
}));

vi.mock("@/app.js", () => ({ createServer }));

const initialEnv = { ...process.env };
const initialArgv = process.argv;
let dir: string;

const run = async (env: string, cliArgs: string[] = []) => {
	const envPath = join(dir, ".env");
	writeFileSync(envPath, env);
	process.argv = ["node", "db-studio", "--env", envPath, "--no-open", ...cliArgs];
	const { Command } = await import("commander");
	cli.program = new Command();
	await main();

	return listen.mock.calls.at(-1)?.[0];
};

describe("main configuration resolution", () => {
	beforeEach(() => {
		listen.mockClear();
		createServer.mockClear();
		vi.mocked(log.warn).mockClear();
		vi.mocked(log.success).mockClear();
		dir = mkdtempSync(join(tmpdir(), "db-studio-main-"));
		process.env = {
			...initialEnv,
			DB_STUDIO_CONFIG_DIR: join(dir, "config"),
			DB_STUDIO_TELEMETRY: "0",
		};
		delete process.env.PORT;
		delete process.env.HOST;
		delete process.env.DATABASE_URL;
	});

	afterEach(() => {
		process.env = { ...initialEnv };
		process.argv = initialArgv;
		rmSync(dir, { recursive: true, force: true });
	});

	it("reads PORT and HOST from .env when not supplied through environment or CLI", async () => {
		expect(await run("PORT=8080\nHOST=127.0.0.2\n")).toMatchObject({
			port: 8080,
			hostname: "127.0.0.2",
		});
	});

	it("prefers the CLI port over .env PORT", async () => {
		expect(await run("PORT=8080\n", ["--port", "9000"])).toMatchObject({ port: 9000 });
	});

	it("opens the DATABASE_URL of the .env file over one the shell exports", async () => {
		process.env.DATABASE_URL = "postgres://user:secret@127.0.0.1:1/shell";

		await run(`DATABASE_URL=postgres://user:secret@127.0.0.1:1/project\n`);

		expect(vi.mocked(log.success)).toHaveBeenCalledWith(
			expect.stringContaining(`DATABASE_URL in ${join(dir, ".env")}`),
		);
	});

	it("prefers environment variables over .env PORT and HOST", async () => {
		process.env.PORT = "7000";
		process.env.HOST = "127.0.0.3";

		expect(await run("PORT=8080\nHOST=127.0.0.2\n")).toMatchObject({
			port: 7000,
			hostname: "127.0.0.3",
		});
	});

	// The CLI loaded .env after the server modules were imported, so a setting read at import
	// time ignored the value .env gave it.
	it("builds the server with the proxy URL and hosts .env sets", async () => {
		await run("DB_STUDIO_PROXY_URL=http://127.0.0.1:4998/\nALLOWED_HOSTS=a.lan, B.lan\n");

		expect(createServer.mock.calls.at(-1)?.[0]).toMatchObject({
			proxyUrl: "http://127.0.0.1:4998",
			allowedHosts: ["a.lan", "b.lan"],
		});
	});

	it("falls back to the default PORT and the loopback HOST when not configured", async () => {
		expect(await run("")).toMatchObject({ port: DEFAULTS.PORT, hostname: "127.0.0.1" });
	});

	// A mistyped --env path started the server silently without the file's settings.
	it("refuses to start when the --env file does not exist", async () => {
		const missing = join(dir, ".env.missing");
		process.argv = ["node", "db-studio", "--env", missing, "--no-open"];
		const { Command } = await import("commander");
		cli.program = new Command();

		await expect(main()).rejects.toThrow(`No .env file at ${missing}`);
		expect(listen).not.toHaveBeenCalled();
	});

	// Nothing listens on port 1, so connecting is refused at once.
	const STALE_URL = "postgres://user:secret@127.0.0.1:1/dead";

	// A stale DATABASE_URL in .env or the shell made the CLI exit before it listened, so the
	// Connect page, where the user could pick another database, never opened.
	it.each([
		["the .env file", () => `DATABASE_URL=${STALE_URL}\n`],
		[
			"the environment",
			() => {
				process.env.DATABASE_URL = STALE_URL;

				return "";
			},
		],
	])("still listens when the DATABASE_URL from %s is unreachable", async (_, setup) => {
		expect(await run(setup())).toMatchObject({ port: DEFAULTS.PORT });

		const warning = String(vi.mocked(log.warn).mock.calls.at(-1)?.[0]);
		expect(warning).toContain("Choose or fix a connection in the browser");
		expect(warning).not.toContain("secret");
	});

	// The desktop app passes --no-database-url: a URL exported in the user's shell made its server
	// exit when unreachable, so the app showed a fatal error instead of the Connect page.
	it("opens no database from the environment or .env with --no-database-url", async () => {
		process.env.DATABASE_URL = STALE_URL;

		expect(await run(`DATABASE_URL=${STALE_URL}\n`, ["--no-database-url"])).toMatchObject({
			port: DEFAULTS.PORT,
		});
		expect(log.success).not.toHaveBeenCalledWith(expect.stringContaining("Using"));
		expect(log.warn).not.toHaveBeenCalled();
	});

	// --status said "using DATABASE_URL" for a URL that came from --database-url.
	it("--status names where the database URL came from", async () => {
		const exit = vi.spyOn(process, "exit").mockImplementation(() => {
			throw new Error("exited");
		});

		try {
			await expect(run("", ["--status", "--database-url", STALE_URL])).rejects.toThrow(
				"exited",
			);
		} finally {
			exit.mockRestore();
		}

		expect(vi.mocked(outro)).toHaveBeenCalledWith(expect.stringContaining("--database-url"));
		expect(outro).toHaveBeenCalledWith(expect.stringMatching(/not tested/i));
	});

	// A nonempty value got a green check even when startup would refuse its syntax.
	it("explains a missing protocol without printing the malformed credentials", async () => {
		const exit = vi.spyOn(process, "exit").mockImplementation(() => {
			throw new Error("reported success");
		});

		try {
			const attempt = run("DATABASE_URL=ada:secret@localhost/shop", ["--status"]);
			await expect(attempt).rejects.toThrow(/postgres:\/\/.*Fields/);
			await expect(attempt).rejects.not.toThrow("secret");
		} finally {
			exit.mockRestore();
		}
	});

	it("refuses to start when the --database-url is unreachable", async () => {
		await expect(run("", ["--database-url", STALE_URL])).rejects.toThrow("Could not connect");
		expect(listen).not.toHaveBeenCalled();
	});
});
