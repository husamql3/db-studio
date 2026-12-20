/**
 * The Connect page shows `Could not connect: <reason>`. Ways the reason can fail the user:
 *
 * 1. Node's `AggregateError` for `localhost` (one refusal per address) has an empty message,
 *    so the page shows a blank reason.
 * 2. `fetch failed` (libSQL, D1, ClickHouse over HTTP) hides the real reason in `cause`.
 * 3. A specific message is replaced by its less useful cause.
 * 4. An inner error or cause echoes a connection URL or auth token, and it reaches the page.
 * 5. An error with no message at all still renders blank.
 *
 * The driver's text rarely says what to do next. Ways the hint after it can fail the user:
 *
 * 6. A refused connection (the database is stopped, or the port is wrong) gets no next step.
 * 7. A host name that does not resolve, or a host that never answers, gets no next step.
 * 8. A refused user name or password gets no hint, whichever engine refused it.
 * 9. A database name the server does not have gets no hint.
 * 10. An error the table does not know gets a wrong hint instead of none.
 * 11. A wrapper's own code (SQL Server's ESOCKET) hides its cause's code, so the hint is lost.
 * 12. The startup check's own timeout, which fires before any driver's, gets no hint.
 * 13. SQL Server's other login-phase errors (a firewall refusal) get the credentials hint.
 * 14. Redis hides why it could not connect behind "Connection is closed.", with no hint.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { connect, connectFailureMessage } from "@/connection.js";
import { checkConnection } from "@/connectors/index.js";
import { STARTUP_TIMEOUT_MS } from "@/connectors/limits.js";
import { closeAllConnections } from "@/open-connections.js";

let dir: string;

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "dbstudio-connect-"));
	process.env.DB_STUDIO_CONFIG_DIR = join(dir, ".dbstudio");
});

afterAll(async () => {
	await closeAllConnections();
	await rm(dir, { recursive: true, force: true });
});

const refused = (address: string) =>
	Object.assign(new Error(`connect ECONNREFUSED ${address}`), { code: "ECONNREFUSED" });

describe("connectFailureMessage", () => {
	it("reads the first inner error of an AggregateError", () => {
		const error = Object.assign(
			new AggregateError([refused("::1:5432"), refused("127.0.0.1:5432")], ""),
			{ code: "ECONNREFUSED" },
		);

		expect(connectFailureMessage(error)).toMatch(/^connect ECONNREFUSED ::1:5432\. /);
	});

	it("unwraps the cause of `fetch failed`, redacting the URL it names", () => {
		const error = new TypeError("fetch failed", {
			cause: new Error("getaddrinfo ENOTFOUND libsql://db.example.io?authToken=tok123"),
		});

		const text = connectFailureMessage(error);

		expect(text).toBe("getaddrinfo ENOTFOUND the configured database");
		expect(text).not.toContain("tok123");
	});

	it("keeps a specific message over its cause", () => {
		const error = new Error('password authentication failed for user "ada"', {
			cause: new Error("socket closed"),
		});

		expect(connectFailureMessage(error)).toBe('password authentication failed for user "ada"');
	});

	it("says to check that the database is running when it refuses", () => {
		expect(connectFailureMessage(refused("::1:5432"))).toBe(
			"connect ECONNREFUSED ::1:5432. Nothing is listening at that host and port: check that the database is running and the port is right.",
		);
	});

	it("says to check the host when it does not resolve or never answers", () => {
		const notFound = new TypeError("fetch failed", {
			cause: Object.assign(new Error("getaddrinfo ENOTFOUND db.exmaple.io"), {
				code: "ENOTFOUND",
			}),
		});

		const timedOut = new Error("Connection terminated due to connection timeout");

		expect(connectFailureMessage(notFound)).toBe(
			"getaddrinfo ENOTFOUND db.exmaple.io. That host name does not resolve: check it for typos.",
		);
		expect(connectFailureMessage(timedOut)).toBe(
			"Connection terminated due to connection timeout. The host did not answer: check the host, the port, and any firewall or VPN in between.",
		);
	});

	it.each([
		["PostgreSQL", { code: "28P01" }],
		["MySQL", { code: "ER_ACCESS_DENIED_ERROR", errno: 1045 }],
		["Oracle", { code: "ORA-01017" }],
	])("says to check the credentials when %s refuses them", (_engine, fields) => {
		const error = Object.assign(new Error("authentication failed"), fields);

		expect(connectFailureMessage(error)).toBe(
			"authentication failed. Check the user name and password.",
		);
	});

	it("says to check the credentials only when SQL Server's login error is about them", () => {
		const loginFailed = Object.assign(new Error("Login failed for user 'sa'."), {
			code: "ELOGIN",
		});

		const firewall = Object.assign(
			new Error(
				"Cannot open server 'x' requested by the login. Client with IP address '1.2.3.4' is not allowed to access the server.",
			),
			{ code: "ELOGIN" },
		);

		expect(connectFailureMessage(loginFailed)).toBe(
			"Login failed for user 'sa'. Check the user name and password.",
		);
		expect(connectFailureMessage(firewall)).toBe(firewall.message);
	});

	it("says to check the host when the startup check times out", async () => {
		vi.useFakeTimers();

		try {
			const check = checkConnection({
				ping: () => new Promise<void>(() => {}),
				close: async () => {},
			}).catch((e) => e);

			await vi.advanceTimersByTimeAsync(STARTUP_TIMEOUT_MS);

			expect(connectFailureMessage(await check)).toMatch(
				/\. The host did not answer: check the host, the port, and any firewall or VPN in between\.$/,
			);
		} finally {
			vi.useRealTimers();
		}
	});

	it("says to check the database name when the server has none by that name", () => {
		const error = Object.assign(new Error('database "shpo" does not exist'), {
			code: "3D000",
		});

		expect(connectFailureMessage(error)).toBe(
			'database "shpo" does not exist. Check the database name at the end of the URL.',
		);
	});

	it("finds the hint under a wrapper whose own code has none", () => {
		const error = Object.assign(new Error("Failed to connect to localhost:1433"), {
			code: "ESOCKET",
			cause: refused("127.0.0.1:1433"),
		});

		expect(connectFailureMessage(error)).toBe(
			"Failed to connect to localhost:1433. Nothing is listening at that host and port: check that the database is running and the port is right.",
		);
	});

	it("adds no hint to an error it does not know", () => {
		const error = Object.assign(new Error("too many connections"), { code: "53300" });

		expect(connectFailureMessage(error)).toBe("too many connections");
	});

	it("never answers blank", () => {
		expect(connectFailureMessage(new Error(""))).toBe("Error");
		expect(connectFailureMessage(new AggregateError([], ""))).toBe("AggregateError");
		expect(connectFailureMessage(new TypeError("", { cause: "" }))).toBe("TypeError");
	});
});

describe("connect", () => {
	it("says why a stopped localhost database refused, without the password", async () => {
		const error = await connect("postgres://ada:s3cret@localhost:1/shop").catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toMatch(
			/^Could not connect: connect ECONNREFUSED (::1|127\.0\.0\.1):1\. Nothing is listening at that host and port: check that the database is running and the port is right\.$/,
		);
		expect(error.message).not.toContain("s3cret");
	});

	it("says why Redis refused, instead of only that the connection closed", async () => {
		const error = await connect("redis://localhost:1").catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toContain("ECONNREFUSED");
		expect(error.message).toContain("Nothing is listening at that host and port");
	});

	it("says to check that SQL Server is running when its socket error wraps the refusal", async () => {
		const error = await connect("mssql://sa:s3cret@localhost:1/master").catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toMatch(
			/\. Nothing is listening at that host and port: check that the database is running and the port is right\.$/,
		);
		expect(error.message).not.toContain("s3cret");
	});

	it("refuses a SQLite URL with no file instead of opening the working directory", async () => {
		const error = await connect("sqlite://", { requireExistingFile: true }).catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toBe("The connection URL names no database file");
	});
});
