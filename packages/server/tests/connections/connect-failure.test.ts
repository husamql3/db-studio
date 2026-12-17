/**
 * The Connect page shows `Could not connect: <reason>`. Ways the reason can fail the user:
 *
 * 1. Node's `AggregateError` for `localhost` (one refusal per address) has an empty message,
 *    so the page shows a blank reason.
 * 2. `fetch failed` (libSQL, D1, ClickHouse over HTTP) hides the real reason in `cause`.
 * 3. A specific message is replaced by its less useful cause.
 * 4. An inner error or cause echoes a connection URL or auth token, and it reaches the page.
 * 5. An error with no message at all still renders blank.
 * 6. A connect timeout gives no recovery steps, or TLS instructions expose credentials.
 */
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, connectFailureMessage } from "@/connection.js";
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
	it("suggests a verified TLS setting for a PostgreSQL plaintext refusal", () => {
		const url = "postgres://user:secret@db/shop";

		const message = connectFailureMessage(
			new Error(`no pg_hba.conf entry for host db, no encryption ${url}`),
			url,
		);

		expect(message).toContain("sslmode=verify-full");
		expect(message).not.toContain("secret");
	});

	it.each([
		"connect ETIMEDOUT",
		"Database startup check timed out",
		"timeout exceeded when trying to connect",
	])("offers recovery for %s", (message) => {
		expect(connectFailureMessage(new Error(message))).toMatch(/host.*port.*retry/i);
	});

	it("reads the first inner error of an AggregateError", () => {
		const error = Object.assign(
			new AggregateError([refused("::1:5432"), refused("127.0.0.1:5432")], ""),
			{ code: "ECONNREFUSED" },
		);

		expect(connectFailureMessage(error)).toBe("connect ECONNREFUSED ::1:5432");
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
			/^Could not connect: connect ECONNREFUSED (::1|127\.0\.0\.1):1$/,
		);
		expect(error.message).not.toContain("s3cret");
	});

	it("refuses a SQLite URL with no file instead of opening the working directory", async () => {
		const error = await connect("sqlite://", { requireExistingFile: true }).catch((e) => e);

		expect(error.status).toBe(400);
		expect(error.message).toBe("The connection URL names no database file");
	});
});
